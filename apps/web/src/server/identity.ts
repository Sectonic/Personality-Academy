import { randomUUID } from 'node:crypto'
import { db } from './db'
import { auth, enabled } from './auth'
import { chatFiles } from './chats'
import { deleteFiles } from './files'
import { limit } from '../limits'

export type Identity = { id: string; user?: string; email?: string; guest?: string }

export async function identity(request: Request, headers: Headers): Promise<Identity> {
  headers.set('Cache-Control', 'private, no-store')
  const guest = request.headers
    .get('cookie')
    ?.match(/(?:^|;\s*)pa_visitor=([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})(?:;|$)/)?.[1]
  const sql = db()
  if (enabled) {
    const session = await auth().api.getSession({ headers: request.headers, query: { disableRefresh: true } })
    if (session?.user.emailVerified) {
      const user = session.user.id
      const [owner] = await sql`select owner from pa_owner where user_id=${user}`
      const id =
        owner?.owner ??
        (
          await sql`insert into pa_owner(user_id) values (${user})
        on conflict(user_id) do update set user_id=excluded.user_id returning owner`
        )[0].owner
      return { id, user, email: session.user.email, guest }
    }
  }
  if (
    guest &&
    (!enabled ||
      !(await sql`select 1 from pa_owner where owner=${guest} union all select 1 from pa_claimed where guest=${guest}`)
        .length)
  )
    return { id: guest }
  const id = randomUUID()
  headers.append(
    'Set-Cookie',
    'pa_visitor=' +
      id +
      '; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax' +
      (new URL(request.url).protocol === 'https:' ? '; Secure' : ''),
  )
  return { id }
}

// Only called with a verified Better Auth session. Never use a guest UUID as an account ID.
export async function claim({ id, guest, email }: Identity) {
  if (!email || !guest) return {}
  return db().begin(async (tx) => {
    await tx`select owner from pa_owner where owner=${id} for update`
    const [claimed] = await tx`insert into pa_claimed(guest) select ${guest}::uuid
      where not exists(select 1 from pa_owner where owner=${guest})
      on conflict do nothing returning guest`
    if (!claimed) return {}
    const rows = await tx`select id,entry_context from chat_thread where visitor=${guest} order by last_turn for update`
    if (
      (
        await tx`select 1 from chat_turn where visitor=${guest} and running_until>now()
      union all select 1 from ai_spend where visitor=${guest} and active_until>now() limit 1`
      ).length
    )
      throw new Error('reply-pending')
    const redirects: Record<string, string> = {}
    for (const row of rows) {
      const [lesson] =
        row.entry_context?.kind === 'lesson'
          ? await tx`select id from chat_thread
        where visitor=${id} and entry_context->>'kind'='lesson' and entry_context->>'id'=${row.entry_context.id}
        order by last_turn desc limit 1`
          : []
      let target = lesson?.id
      if (!target) {
        const [copy] =
          await tx`insert into chat_thread(visitor,id,title,created_at,pinned,renamed,entry_context,last_turn)
          select ${id},id,title,created_at,pinned,renamed,entry_context,last_turn from chat_thread where visitor=${guest} and id=${row.id}
          on conflict do nothing returning id`
        if (!copy) {
          target = randomUUID()
          await tx`insert into chat_thread(visitor,id,title,created_at,pinned,renamed,entry_context,last_turn)
            select ${id},${target},title,created_at,pinned,renamed,entry_context,last_turn from chat_thread where visitor=${guest} and id=${row.id}`
        } else target = row.id
      }
      if (target !== row.id) redirects[row.id] = target
      await tx`update chat_turn set visitor=${id},thread=${target} where visitor=${guest} and thread=${row.id}`
      await tx`update chat_share set visitor=${id},thread=${target} where visitor=${guest} and thread=${row.id}`
      if (lesson)
        await tx`update chat_thread set last_turn=(select max(id) from chat_turn where visitor=${id} and thread=${target})
        where visitor=${id} and id=${target}`
      await tx`delete from chat_thread where visitor=${guest} and id=${row.id}`
    }
    await tx`insert into daily_usage as u(visitor,day,used)
      select ${id},day,used from daily_usage where visitor=${guest}
      on conflict(visitor) do update set day=excluded.day,used=case when u.day=excluded.day
      then greatest(u.used,least(${limit}::int,u.used+excluded.used)) else excluded.used end where u.day<=excluded.day`
    await tx`delete from daily_usage where visitor=${guest}`
    return redirects
  })
}

// Recheck the authenticated session under lock. Delete the owner and user together so a
// failed delete cannot detach saved conversations from a still-active account.
export async function deleteAccount(userId: string, sessionId: string) {
  const files = await db().begin(async (tx) => {
    const [session] = await tx`select id from pa_auth_session
      where id=${sessionId} and "userId"=${userId} and "expiresAt">now()
      and "createdAt">now()-interval '1 day' for update`
    if (!session) return null
    const [account] = await tx`delete from pa_owner where user_id=${userId} returning owner`
    const paths = account ? await chatFiles(tx, account.owner) : []
    if (account) {
      // Turns and shared snapshots cascade from their thread.
      await tx`delete from chat_thread where visitor=${account.owner}`
      await tx`delete from daily_usage where visitor=${account.owner}`
      await tx`delete from user_type where visitor=${account.owner}`
    }
    // Sessions and linked logins cascade from the Better Auth user.
    await tx`delete from pa_user where id=${userId}`
    return paths
  })
  if (!files) return false
  await deleteFiles(files)
  return true
}
