import { createHash, randomBytes } from 'node:crypto'
import { getRequestIP } from '@tanstack/react-start/server'
import type { TransactionSql } from 'postgres'
import { z } from 'zod'
import { db } from './db'
import { readJson } from './guards'
import { searchCurated } from './supermemory'
import { allowed, curatedHits, embed, matcher, search, type Rules, type Source } from './typing-search'
import { logServerError } from './log'

const field = z
  .string()
  .trim()
  .min(1)
  .max(256)
  .refine((s) => !s.includes('\0'))
const list = z.array(field).max(128).default([])
const rules = z.strictObject({
  personId: z.int32().positive().nullish(),
  subjectName: field.optional(),
  evalRunId: field.optional(),
  label: field.optional(),
  excludeTerms: list,
  excludeKinds: list,
  excludeSourceIds: list,
})
const query = field.regex(/[\p{L}\p{N}]/u)
const limit = z.int().min(1).max(12)
const searchInput = z.strictObject({
  query,
  limit: limit.default(8),
  kind: z.enum(['library', 'glossary', 'ebook']).optional(),
  backend: z.enum(['postgres', 'supermemory']).default('postgres'),
})
const glossary = z.strictObject({ term: query, limit: limit.default(5) })
const passage = z
  .strictObject({
    sourceId: field,
    start: z.int32().positive().default(1),
    end: z.int32().positive().optional(),
  })
  .refine(({ start, end }) => end === undefined || (end >= start && end - start < 60))

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } })
const missing = () => json({ error: 'Not found' }, 404)
const invalid = () => json({ error: 'Invalid request' }, 400)
const unauthorized = () => json({ error: 'Unauthorized' }, 401)
const hash = (token: string) => createHash('sha256').update(token).digest('hex')

function admin(request: Request) {
  const key = process.env.TYPING_API_ADMIN_KEY
  if (key) return request.headers.get('authorization') === 'Bearer ' + key
  return (
    !process.env.VERCEL &&
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(getRequestIP() ?? '') &&
    ['127.0.0.1', 'localhost', '[::1]'].includes(new URL(request.url).hostname) &&
    !['authorization', 'origin', 'forwarded', 'x-forwarded-for', 'x-real-ip'].some((h) =>
      request.headers.has(h),
    )
  )
}

async function createSession(request: Request) {
  const parsed = rules.safeParse(await readJson(request, 65536))
  if (!parsed.success) return invalid()
  const data = parsed.data
  const token = randomBytes(32).toString('base64url')
  const sql = db()
  const [row] = await sql`insert into typing_sessions
    (token_hash,person_id,subject_name,eval_run_id,label,exclude_terms,exclude_source_ids,exclude_kinds)
    select ${hash(token)},${data.personId ?? null}::int,${data.subjectName ?? null},
      ${data.evalRunId ?? null},${data.label ?? null},${data.excludeTerms}::text[],
      ${data.excludeSourceIds}::text[],${data.excludeKinds}::text[]
    where ${data.personId == null} or exists(select from person where id=${data.personId ?? null})
    returning id`
  return row ? json({ sessionId: row.id, token }) : invalid()
}

async function audit(id: string) {
  if (!z.uuid().safeParse(id).success) return missing()
  const sql = db()
  const [session] = await sql`select id,person_id,subject_name,eval_run_id,label,exclude_terms,
    exclude_source_ids,exclude_kinds,created_at from typing_sessions where id=${id}`
  if (!session) return missing()
  const logs = await sql`select * from typing_query_logs where session_id=${id} order by created_at,id`
  return json({ session, logs })
}

const sourcesFor = (sql: ReturnType<typeof db> | TransactionSql, ids: string[], withBody: boolean) =>
  sql<Source[]>`select id source_id,title,kind,case when ${withBody} then body else '' end body
    from kb_sources where id=any(${ids}::text[])`

type Log = {
  backend: 'postgres' | 'supermemory'
  mode: string
  hits: number
  filtered: number
  blocked: boolean
}
async function lookup(endpoint: string, args: unknown, session: Rules, log: Log, embedding: typeof embed) {
  const sql = db()
  const pattern = matcher(session)
  const accept = (source: Source) => {
    if (allowed(session, pattern, source)) return true
    log.filtered++
    return false
  }
  if (endpoint === 'passage') {
    const input = passage.safeParse(args)
    if (!input.success) return invalid()
    log.mode = 'passage'
    const { sourceId, start, end } = input.data
    const [row] = await sql<
      Source[]
    >`select id source_id,title,kind,body from kb_sources where id=${sourceId}`
    if (!row || !accept(row)) return missing()
    const { body, ...source } = row
    const lines = body.split('\n').slice(start - 1, end ?? start + 59)
    if (!lines.length) return missing()
    log.hits = 1
    return json({ ...source, start, end: start + lines.length - 1, lines })
  }
  if (endpoint === 'glossary') {
    const input = glossary.safeParse(args)
    if (!input.success) return invalid()
    log.mode = 'glossary'
    const { term, limit } = input.data
    if (pattern?.test(term)) {
      log.blocked = true
      return json({ hits: [] })
    }
    const rows = await sql<Source[]>`select id source_id,title,kind,body from kb_sources
      where kind='glossary' and strpos(lower(title),lower(${term}))>0
      order by strpos(lower(title),lower(${term})),length(title),id`
    const hits = rows
      .filter(accept)
      .slice(0, limit)
      .map(({ body, ...source }) => ({ ...source, snippet: body.split('\n', 4).join(' ').slice(0, 750) }))
    log.hits = hits.length
    return json({ hits })
  }
  const input = searchInput.safeParse(args)
  if (!input.success) return invalid()
  const { query, kind, limit, backend } = input.data
  const curated = backend === 'supermemory'
  log.backend = backend
  log.mode = curated ? 'hybrid' : 'fts'
  const reply = (hits: unknown[]) => {
    log.hits = hits.length
    return json({ ...(curated && { backend }), mode: log.mode, hits })
  }
  if (pattern?.test(query)) {
    log.blocked = true
    return reply([])
  }
  if (curated) {
    let found
    try {
      // 100 is Supermemory's maximum. It has no compound filter, so kind is applied here.
      found = await searchCurated(query, { limit: 100, signal: AbortSignal.timeout(10_000) })
    } catch (error) {
      // Never substitute Postgres results: that would silently corrupt a backend comparison.
      logServerError('[typing] Supermemory search failed', error, { route: '/api/typing/search', status: 502 })
      return json({ error: 'Supermemory unavailable' }, 502)
    }
    if (kind) found = found.filter((hit) => hit.source.kind === kind)
    const ids = [...new Set(found.map((hit) => hit.source.sourceId))]
    return reply(curatedHits(found, await sourcesFor(sql, ids, !!pattern), limit, accept))
  }
  const vector = await embedding(query).catch(() => undefined)
  if (vector) log.mode = 'hybrid'
  // A concurrent reimport must never pair old snippets with new exclusion decisions.
  const { candidates, rows } = await sql.begin('isolation level repeatable read read only', async (tx) => {
    const candidates = await search(tx, query, kind, vector)
    const ids = [...new Set(candidates.map((c) => c.source_id))]
    return { candidates, rows: await sourcesFor(tx, ids, !!pattern) }
  })
  const sources = new Map(rows.map((row) => [row.source_id, row]))
  const hits = []
  for (const { content, ...chunk } of candidates) {
    const source = sources.get(chunk.source_id)
    if (!source || !accept(source)) continue
    const offset = Math.max(0, content.toLowerCase().indexOf(query.toLowerCase()) - 200)
    hits.push({
      ...chunk,
      title: source.title,
      kind: source.kind,
      snippet: content.slice(offset, offset + 650),
    })
    if (hits.length === limit) break
  }
  return reply(hits)
}

export async function typing(request: Request, embedding = embed) {
  const endpoint = new URL(request.url).pathname.slice('/api/typing/'.length)
  const logs = /^sessions\/([^/]+)\/logs$/.exec(endpoint)
  if (endpoint === 'sessions' || logs) {
    if (!admin(request)) return unauthorized()
    if (logs) return request.method === 'GET' ? audit(logs[1]) : missing()
    return request.method === 'POST' ? createSession(request) : missing()
  }
  if (!['search', 'glossary', 'passage'].includes(endpoint) || request.method !== 'POST') return missing()
  const token = request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
  if (!token) return unauthorized()
  const sql = db()
  const [session] = await sql<(Rules & { id: string })[]>`select id,subject_name,exclude_terms,
    exclude_source_ids,exclude_kinds from typing_sessions where token_hash=${hash(token)}`
  if (!session) return unauthorized()
  const started = performance.now()
  const log: Log = { backend: 'postgres', mode: 'invalid', hits: 0, filtered: 0, blocked: false }
  const args = await readJson(request)
  let response: Response
  try {
    response = await lookup(endpoint, args, session, log, embedding)
  } catch (error) {
    logServerError('[typing] request failed', error, { route: '/api/typing/' + endpoint, status: 500 })
    response = json({ error: 'Request failed' }, 500)
  }
  // jsonb rejects NUL and isolated UTF-16 surrogates even in invalid requests.
  const serialized = JSON.stringify(args).replace(/\\\\|\\(?:u0000|ud[89a-f][a-f0-9]{2})/gi, (escape) =>
    escape.length === 2 ? escape : '�',
  )
  await sql`insert into typing_query_logs(session_id,endpoint,args,backend,mode,hits,filtered,blocked,status,latency_ms)
    values(${session.id},${endpoint},${serialized}::text::jsonb,
      ${log.backend},${log.mode},${log.hits},${log.filtered},${log.blocked || !response.ok},${response.status},
      ${Math.round(performance.now() - started)})`
  return response
}
