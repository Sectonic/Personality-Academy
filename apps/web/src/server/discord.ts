import { waitUntil } from '@vercel/functions'
import { z } from 'zod'
import type { DiscordAccount, DiscordProblem, DiscordStanding } from '../contracts'
import { auth, providers } from './auth'
import { db } from './db'
import { logServerError } from './log'
import { memberKey } from './network'

const api = 'https://discord.com/api/v10'
export const guildId = () => process.env.DISCORD_GUILD_ID?.trim() || '834150982811123782'

const guildList = z.array(z.object({ id: z.string() }))
const profile = z.object({ username: z.string(), global_name: z.string().nullish(), avatar: z.string().nullish() })

export type Inspection =
  | { kind: 'found'; member: boolean; name?: string; avatar?: string | null }
  | { kind: 'reconnect' }
  | { kind: 'busy'; retryAfter: number }

const get = (path: string, token: string) =>
  fetch(api + path, { headers: { authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(5000) })

// Ask Discord itself whether this token's owner is in the server. `token` is asked again with
// `renew` when Discord rejects the first one, since access can be revoked before it expires.
export async function inspect(token: (renew: boolean) => Promise<string | undefined>): Promise<Inspection> {
  for (const renew of [false, true]) {
    const bearer = await token(renew)
    if (!bearer) return { kind: 'reconnect' }
    try {
      // The name and picture are only for display, so their failure never decides membership.
      const [guilds, me] = await Promise.all([
        get('/users/@me/guilds', bearer),
        get('/users/@me', bearer)
          .then(async (res) => (res.ok ? profile.safeParse(await res.json()).data : undefined))
          .catch(() => undefined),
      ])
      if (guilds.status === 401) continue
      // The connection predates the `guilds` permission.
      if (guilds.status === 403) return { kind: 'reconnect' }
      if (!guilds.ok) {
        const wait = Number(guilds.headers.get('retry-after'))
        return { kind: 'busy', retryAfter: wait > 0 ? Math.min(Math.ceil(wait), 900) : 0 }
      }
      const guild = guildId()
      return {
        kind: 'found',
        member: guildList.parse(await guilds.json()).some(({ id }) => id === guild),
        ...(me && { name: me.global_name || me.username, avatar: me.avatar ?? null }),
      }
    } catch (error) {
      logServerError('[discord] membership check failed', error)
      return { kind: 'busy', retryAfter: 0 }
    }
  }
  return { kind: 'reconnect' }
}

// Better Auth's token refresh has no timeout of its own, and signing in waits for this check.
const deadline = (ms: number) => new Promise<Inspection>((resolve) => setTimeout(resolve, ms, { kind: 'busy', retryAfter: 0 }))

async function accessToken(userId: string, accountId: string, renew: boolean) {
  const body = { userId, accountId }
  try {
    const { accessToken } = renew ? await auth().api.refreshToken({ body }) : await auth().api.getAccessToken({ body })
    return accessToken || undefined
  } catch {
    return undefined // Better Auth logs the cause. The person can reconnect.
  }
}

// Claiming `tried_at` first means parallel requests never race to spend one rotating refresh token,
// and repeated presses cannot hammer Discord. A failed check keeps the last answer.
export async function checkDiscord(user: string, cooldown = 60): Promise<DiscordProblem | undefined> {
  if (!providers.discord) return
  const sql = db()
  const claimed = await sql`
    insert into pa_discord as d (login_id, tried_at)
      select id, now() from pa_login where "userId"=${user} and "providerId"='discord'
    on conflict (login_id) do update set tried_at=now()
      where d.tried_at <= now() - make_interval(secs => ${cooldown})
    returning login_id`
  if (!claimed.length) return 'wait'
  const problems = await Promise.all(
    claimed.map(async ({ login_id: login }) => {
      const result = await Promise.race([inspect((renew) => accessToken(user, login, renew)), deadline(6000)])
      if (result.kind === 'found')
        await sql`update pa_discord set in_server=${result.member}, checked_at=now(), tried_at=now(), failed_at=null,
          name=coalesce(${result.name ?? null}, name),
          avatar=case when ${result.name !== undefined} then ${result.avatar ?? null} else avatar end
          where login_id=${login}`
      else
        await sql`update pa_discord set failed_at=coalesce(failed_at, now()),
          tried_at=now() + make_interval(secs => ${result.kind === 'busy' ? result.retryAfter : 0}) where login_id=${login}`
      return result.kind === 'found' ? undefined : result.kind
    }),
  )
  // An older connection that no longer works does not matter while another one does.
  return problems.every(Boolean) ? problems[0] : undefined
}

// The stored answer, so chat never waits for Discord. An old one is refreshed after the response.
// Membership lapses three days after checks start failing. `member` counts messages per Discord
// identity, so moving it between accounts does not start the day again.
export async function discordStanding(user?: string): Promise<{ standing?: DiscordStanding; member?: string }> {
  if (!providers.discord || !user) return {}
  const rows = await db()`
    select l."accountId" as id,
      coalesce(d.in_server and (d.failed_at is null or d.failed_at > now() - interval '3 days'), false) as verified,
      d.login_id is null or (d.tried_at < now() - interval '15 minutes'
        and not (d.in_server and d.checked_at > now() - interval '1 day')) as stale
    from pa_login l left join pa_discord d on d.login_id=l.id
    where l."userId"=${user} and l."providerId"='discord' order by l."accountId"`
  if (!rows.length) return { standing: 'unlinked' }
  if (rows.some((row) => row.stale))
    waitUntil(checkDiscord(user).catch((error) => logServerError('[discord] background check failed', error)))
  const verified = rows.find((row) => row.verified)
  return verified ? { standing: 'verified', member: memberKey(verified.id) } : { standing: 'linked' }
}

export async function discordAccount(user: string): Promise<DiscordAccount> {
  const { standing } = await discordStanding(user)
  if (!standing || standing === 'unlinked') return { standing: 'unlinked' }
  const [row] = await db()`
    select l."accountId" as id, d.name, d.avatar,
      coalesce(not d.in_server and d.checked_at is not null, false) as absent,
      exists(select 1 from pa_login o where o."userId"=${user} and o."providerId"<>'discord') as removable
    from pa_login l left join pa_discord d on d.login_id=l.id
    where l."userId"=${user} and l."providerId"='discord'
    order by d.in_server desc nulls last, d.checked_at desc nulls last limit 1`
  if (!row) return { standing: 'unlinked' }
  return {
    standing,
    name: row.name,
    avatar: row.avatar && `https://cdn.discordapp.com/avatars/${row.id}/${row.avatar}.png?size=96`,
    absent: row.absent,
    removable: row.removable,
  }
}

// Never remove the only way into an account. The verification row goes with its login.
export async function unlinkDiscord(user: string) {
  return db().begin(async (tx) => {
    const logins = await tx`select "providerId" as provider from pa_login where "userId"=${user} for update`
    if (logins.every(({ provider }) => provider === 'discord')) return false
    await tx`delete from pa_login where "userId"=${user} and "providerId"='discord'`
    return true
  })
}
