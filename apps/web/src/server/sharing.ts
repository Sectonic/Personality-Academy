import { lessonTitle } from '../lessons'
import { describeOrigin, type Origin } from '../origin'
import { entryContext } from '../entry'
import { z } from 'zod'
import { fileUrl } from '../attachments'
import type { Attachment } from '../attachments'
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
    const [thread] = await sql`select title,renamed,entry_context from chat_thread where visitor=${visitor} and id=${threadId} for update`
    if (!thread) return { status: 404, links: [], personalized: false, files: false }
    if (action === 'revoke') {
      await sql`delete from chat_share where visitor=${visitor} and thread=${threadId}`
    } else if (action === 'create') {
      // Keep the origin with this snapshot, never the learner's private progress.
      const origin = entryContext.safeParse(thread.entry_context).data
      const entry = origin && describeOrigin(origin)
      const title = origin?.kind === 'lesson' ? lessonTitle(origin.id, thread.title, thread.renamed) : thread.title
      const [result] = await sql`
        with snapshot as (
          select jsonb_agg(jsonb_build_object('question',question,'answer',answer,'visual',visual)
            -- Only when there are any, so a chat without files still matches the copy it already has.
            || case when details ? 'attachments' then jsonb_build_object('attachments',details->'attachments') else '{}' end
            order by id) filter (where status='done') as turns,
            bool_or(running_until > now()) as busy
          from chat_turn where visitor=${visitor} and thread=${threadId}
        ), latest as (
          select title,turns,entry_context from chat_share where visitor=${visitor} and thread=${threadId}
          order by created_at desc limit 1
        ), published as (
          insert into chat_share(visitor,thread,title,turns,entry_context)
          select ${visitor},${threadId},${title},s.turns,${entry ? sql.json(entry) : null} from snapshot s
          where s.turns is not null and s.busy is not true
            and not exists(select from latest where title=${title} and turns=s.turns and entry_context is not distinct from ${entry ? sql.json(entry) : null}::jsonb)
        )
        select busy is true or turns is null as unavailable from snapshot`
      if (result.unavailable) return { status: 409, links: [], personalized: false, files: false }
    }
    const links = await sql`select id,title,created_at as "createdAt" from chat_share
      where visitor=${visitor} and thread=${threadId} order by created_at desc`
    // The saved type itself is never copied, but a reply that used it may mention it.
    const [{ personalized, files }] = await sql`select coalesce(bool_or(details ? 'personalized'),false) as personalized,
      coalesce(bool_or(details ? 'attachments'),false) as files
      from chat_turn where visitor=${visitor} and thread=${threadId} and status='done'`
    return { status: 200, links, personalized: personalized as boolean, files: files as boolean }
  })
}

export async function snapshot(id: string): Promise<Snapshot | null> {
  if (!z.uuid().safeParse(id).success) return null
  type Turn = Pick<Parameters<typeof botRow>[0], 'question' | 'answer' | 'visual'> & { attachments?: Attachment[] }
  const sql = db()
  const [row] = await sql<{title:string; created_at:Date; turns:Turn[]; entry_context:Origin | null}[]>`
    select title,created_at,turns,entry_context from chat_share where id=${id}`
  if (!row) return null
  const messages: Snapshot['messages'] = []
  row.turns.forEach(({ attachments, ...turn }, i) => {
    // The link is what opens a shared file, so each is addressed through it.
    const files = attachments?.map((file) => ({ ...file, ...(file.path && { preview: fileUrl(file.path, id) }) }))
    messages.push({ id: 'q'+i, role: 'user', seq: 0, text: turn.question, queued: false, ...(files && { attachments: files }) },
      botRow({ ...turn, id: String(i), run: null, status: 'done' }))
  })
  const entry = row.entry_context
  // Copies made earlier also stored what was on show. Only the place goes out.
  return { ...(entry && { entry: { place: entry.place } }), title: row.title, createdAt: row.created_at.toISOString(), messages }
}
