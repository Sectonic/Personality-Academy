import { isStored } from '../attachments'
import type { Attachment } from '../attachments'
import { lessonTitle } from '../lessons'
import { entryContext, type EntryContext } from '../entry'
import { z } from 'zod'
import type { TransactionSql } from 'postgres'
import type { BotMessage, Message, Thread } from '../threads'
import type { Visual } from '../script'
import type { Compaction } from './compaction'
import { restoreSpectrum } from './spectra'
import { db } from './db'
import { deleteFiles } from './files'

export const edit = z.discriminatedUnion('action', [
  z.object({ action: z.literal('stop'), id: z.uuid(), run: z.uuid() }),
  z.object({ action: z.literal('remove'), id: z.uuid() }),
  z.object({ action: z.literal('rename'), id: z.uuid(), title: z.string().trim().min(1).max(60) }),
  z.object({ action: z.literal('pin'), id: z.uuid(), pinned: z.boolean() }),
])

export type ThreadEdit = z.infer<typeof edit>

export async function editThread(visitor: string, change: ThreadEdit) {
  const sql = db()
  const id = change.id
  switch (change.action) {
    case 'stop':
      await sql`update chat_turn set running_until=null
        where visitor=${visitor} and thread=${id} and run_id=${change.run} and running_until is not null`
      break
    case 'remove': {
      const paths = await sql.begin(async (tx) => {
        const files = await chatFiles(tx, visitor, id)
        await tx`delete from chat_thread where visitor=${visitor} and id=${id}`
        return files
      })
      await deleteFiles(paths)
      break
    }
    case 'rename':
      await sql`update chat_thread set title=${change.title}, renamed=true where visitor=${visitor} and id=${id}`
      break
    case 'pin':
      await sql`update chat_thread set pinned=${change.pinned} where visitor=${visitor} and id=${id}`
  }
}

// Where the files of one chat are stored, or of every chat a visitor has.
export async function chatFiles(sql: TransactionSql, visitor: string, thread?: string) {
  const rows = await sql<{ path: string }[]>`select distinct f->>'path' as path from chat_turn m
    cross join lateral jsonb_array_elements(m.details->'attachments') f
    where m.visitor=${visitor} ${thread ? sql`and m.thread=${thread}` : sql``} and f ? 'path'`
  return rows.map((row) => row.path)
}

export async function beginTurn(visitor: string, thread: string, question: string, run?: string, entry?: EntryContext, attachments?: readonly Attachment[]) {
  const sql = db()
  // What each file is and where its private copy lives. Never the file itself.
  const files = attachments?.filter(isStored).map(({ name, mediaType, size, path }) => ({ name, mediaType, size, path }))
  const title = entry?.kind === 'lesson' ? lessonTitle(entry.id, question) : question.length > 34 ? question.slice(0, 33).trim() + '…' : question
  // Keep saving replies even if the application rolls out before the recall migration.
  const { id: turn, tracks_recall } = await sql.begin(async (tx) => {
    const [created] = await tx`insert into chat_thread (visitor,id,title) values (${visitor},${thread},${title})
      on conflict do nothing returning to_jsonb(chat_thread) ? 'entry_context' as supports_entry`
    if (entry && created?.supports_entry)
      await tx`update chat_thread set entry_context=${tx.json(entry)} where visitor=${visitor} and id=${thread}`
    const [row] = await tx`insert into chat_turn (visitor,thread,question,run_id,running_until,details)
      values (${visitor},${thread},${question},${run ?? null},case when ${!!run} then now() + interval '4 minutes' end,${files ? tx.json({ attachments: files }) : null})
      returning id, to_jsonb(chat_turn) ? 'recall_keys' as tracks_recall`
    await tx`update chat_thread set last_turn=greatest(last_turn,${row.id}::bigint) where visitor=${visitor} and id=${thread}`
    return row
  })
  // An explicit Stop clears the lease. A late worker cannot overwrite it.
  return async (reply: { details?: TurnDetails; recallKeys?: string[]; text: string; visual?: Visual; visuals?: Visual[]; title?: string; status: 'done' | 'error' | 'stopped' }) => {
    const payload = reply.visuals?.length ? reply.visuals : reply.visual
    return sql.begin(async (tx) => {
      const saved = await tx`update chat_turn set answer=${reply.text}, ${withDetails(reply.details)}, visual=${payload ? sql.json(payload) : null},
        ${tracks_recall && reply.recallKeys?.length ? tx`recall_keys=${reply.recallKeys},` : tx``}
        status=${reply.status}, running_until=null where visitor=${visitor} and id=${turn}
        and (${!run} or running_until > now()) returning id`
      if (!saved.length || !reply.title || reply.status !== 'done') return
      const [changed] = await tx`update chat_thread set title=${reply.title}
        where visitor=${visitor} and id=${thread} and last_turn=${turn} and not renamed
        returning title`
      return changed?.title as string | undefined

    })
  }
}

// Added to what the turn already has, since its files were stored when it began.
export const withDetails = (details: TurnDetails = {}) => db()`details=coalesce(details,'{}'::jsonb) || ${db().json(details)}`

const cursor = z.string().regex(/^[1-9]\d{0,18}$/).refine((s) => BigInt(s) <= 9223372036854775807n)
export const historyQuery = z.union([
  z.object({ thread: z.uuid(), before: cursor.optional() }).strict(),
  z.object({ selected: z.uuid().optional() }).strict(),
  z.object({ recent: cursor }).strict(),
])

const recentSize = 25
const turnSize = 20
// A device opening Learn needs all completed objectives, even for unpaged turns.
function lessonEntry(sql: ReturnType<typeof db>) {
  return sql`case when t.entry_context->>'kind'='lesson' then
    jsonb_set(t.entry_context, '{covered}', to_jsonb(array(
      select distinct n from chat_turn m cross join lateral jsonb_array_elements(m.details->'covered') n
      where m.visitor=t.visitor and m.thread=t.id and m.status='done'
      union select n from jsonb_array_elements(t.entry_context->'covered') n order by 1
    ))) end`
}

type Summary = Pick<Thread, 'id' | 'title' | 'pinned' | 'renamed' | 'entry'> & { activity: string; lessonId?: string | null }
export type RecentPage = { threads: Summary[]; next?: string; selected?: TurnPage }
export type TurnPage = { entry?: EntryContext; messages: Message[]; before?: string }

export async function chats(visitor: string, recent?: string, selected?: string): Promise<RecentPage> {
  const sql = db()
  const rows = await sql<Summary[]>`
    select id,title,pinned,renamed,last_turn::text as activity,entry_context->>'id' as "lessonId" from chat_thread
    where visitor=${visitor} and not pinned and last_turn is not null and entry_context->>'kind' is distinct from 'lesson'
    ${recent ? sql`and last_turn < ${recent}` : sql``}
    order by last_turn desc limit ${recentSize + 1}`
  const threads = rows.slice(0, recentSize)
  const next = rows.length > recentSize ? threads.at(-1)?.activity : undefined
  if (recent) return { threads, next }
  // Lessons live on Learn even after their last turn falls outside the Recent page.
  // Return only the latest thread per lesson if an older session created duplicates.
  const extra = await sql<Summary[]>`
    select id,title,pinned,renamed,last_turn::text as activity,entry_context->>'id' as "lessonId", ${lessonEntry(sql)} as entry from chat_thread t
    where visitor=${visitor} and last_turn is not null and (
      (pinned and entry_context->>'kind' is distinct from 'lesson') or id=${selected ?? null}::uuid
      or id in (
        select distinct on (entry_context->>'id') id from chat_thread
        where visitor=${visitor} and last_turn is not null and entry_context->>'kind'='lesson'
        order by entry_context->>'id',last_turn desc
      )
    )
    order by last_turn desc`
  for (const t of extra) if (t.lessonId) t.title = lessonTitle(t.lessonId, t.title, t.renamed)
  const include = selected && extra.some((t) => t.id === selected)
  return {
    threads: [...extra.filter((t) => t.pinned), ...threads, ...extra.filter((t) => !t.pinned && !threads.some((r) => r.id === t.id))],
    next,
    selected: include ? await turns(visitor, selected) : undefined,
  }
}

// `personalized` marks a reply written with the user's saved type at hand, so Share can say so.
// `attachments` belongs to the question. The rest belongs to the reply. `compaction` summarizes earlier turns
// for the next reply and never leaves the server.
type TurnDetails = { steps?: string[]; covered?: number[]; personalized?: boolean; attachments?: Attachment[]; compaction?: Compaction }
type Row = { details?: TurnDetails | null; id: string; run: string | null; question: string; answer: string; visual: Visual | Visual[] | null; status: BotMessage['status'] }

export function botRow(row: Row): BotMessage {
  const visuals = Array.isArray(row.visual) ? row.visual : row.visual ? [row.visual] : []
  for (const visual of visuals) {
    if (visual.kind === 'spectra') visual.rows = visual.rows.map(restoreSpectrum)
  }
  const { attachments: _files, compaction: _summary, ...details } = row.details ?? {}
  return {
    id: 'r' + row.id, seq: 0, role: 'bot', text: row.answer, status: row.status,
    ...details,
    ...(row.run && { run: row.run }),
    ...(Array.isArray(row.visual) ? { visuals } : { visual: row.visual ?? undefined }),
  }
}

function turnFields() {
  return db()`m.id::text as id,m.question,m.answer,m.visual,m.details,m.run_id as run,
    case when m.running_until>now() then 'thinking' else m.status end as status`
}

export async function readRun(visitor: string, run: string) {
  const sql = db()
  const [row] = await sql<(Row & { title: string })[]>`
    select ${turnFields()},t.title from chat_turn m join chat_thread t on t.visitor=m.visitor and t.id=m.thread
    where m.visitor=${visitor} and m.run_id=${run}`
  return row ? { message: botRow(row), title: row.title } : null
}

export async function turns(visitor: string, thread: string, before?: string): Promise<TurnPage> {
  const sql = db()
  const rows = await sql<Row[]>`
    select ${turnFields()} from chat_turn m
    where visitor=${visitor} and thread=${thread}
    ${before ? sql`and m.id < ${before}` : sql``}
    order by m.id desc limit ${turnSize + 1}`
  const messages: Message[] = []
  for (const row of rows.slice(0, turnSize).reverse()) {
    messages.push(
      { id: 'q' + row.id, seq: 0, role: 'user', text: row.question, queued: false, ...(row.details?.attachments && { attachments: row.details.attachments }) },
      botRow(row),
    )
  }
  const [origin] = !before && rows.length
    ? await sql`select coalesce(${lessonEntry(sql)},t.entry_context) as entry from chat_thread t where visitor=${visitor} and id=${thread}`
    : []
  const entry = entryContext.safeParse(origin?.entry).data
  return { ...(entry && { entry }), messages, before: rows.length > turnSize ? rows[turnSize - 1].id : undefined }
}
