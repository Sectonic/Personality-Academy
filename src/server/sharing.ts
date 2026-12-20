import { z } from 'zod'
import type { Snapshot } from '../sharing'
import { botRow } from './chats'
import { db } from './db'

export const shareEdit = z.object({
  threadId: z.uuid(),
  action: z.enum(['create', 'list', 'revoke']),
}).strict()

export async function manageShares(visitor: string, { threadId, action }: z.infer<typeof shareEdit>) {
  return db().begin(async (sql) => {
    // Serialize double clicks and revocation, including across multiple tabs.
    const [thread] = await sql`select title from chat_thread where visitor=${visitor} and id=${threadId} for update`
    if (!thread) return { status: 404, links: [] }
    if (action === 'revoke') {
      await sql`delete from chat_share where visitor=${visitor} and thread=${threadId}`
    } else if (action === 'create') {
      const [result] = await sql`
        with snapshot as (
          select jsonb_agg(jsonb_build_object('question',question,'answer',answer,'visual',visual)
            order by id) filter (where status='done') as turns,
            bool_or(running_until > now()) as busy
          from chat_turn where visitor=${visitor} and thread=${threadId}
        ), latest as (
          select title,turns from chat_share where visitor=${visitor} and thread=${threadId}
          order by created_at desc limit 1
        ), published as (
          insert into chat_share(visitor,thread,title,turns)
          select ${visitor},${threadId},${thread.title},s.turns from snapshot s
          where s.turns is not null and s.busy is not true
            and not exists(select from latest where title=${thread.title} and turns=s.turns)
        )
        select busy is true or turns is null as unavailable from snapshot`
      if (result.unavailable) return { status: 409, links: [] }
    }
    const links = await sql`select id,title,created_at as "createdAt" from chat_share
      where visitor=${visitor} and thread=${threadId} order by created_at desc`
    return { status: 200, links }
  })
}

export async function snapshot(id: string): Promise<Snapshot | null> {
  if (!z.uuid().safeParse(id).success) return null
  type Turn = Pick<Parameters<typeof botRow>[0], 'question' | 'answer' | 'visual'>
  const sql = db()
  const [row] = await sql<{title:string; created_at:Date; turns:Turn[]}[]>`
    select title,created_at,turns from chat_share where id=${id}`
  if (!row) return null
  const messages: Snapshot['messages'] = []
  row.turns.forEach((turn, i) => {
    messages.push({ id: 'q'+i, role: 'user', seq: 0, text: turn.question, queued: false },
      botRow({ ...turn, id: String(i), run: null, status: 'done' }))
  })
  return { title: row.title, createdAt: row.created_at.toISOString(), messages }
}
