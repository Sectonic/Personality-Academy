import { z } from 'zod'
import { jargon, openCorpus } from './corpus'

const field = z.string().trim().min(1).max(256)
const list = z.array(field).max(128).optional()
const rules = z.strictObject({
  subjectSlug: field.optional(),
  label: field.optional(),
  excludeTerms: list,
  excludeKinds: list,
  excludeSourceIds: list,
})
const query = field.refine((s) => Boolean(jargon(s)))
const limit = z.number().int().min(1).max(12)
const search = z.strictObject({
  query,
  limit: limit.default(8),
  kind: z.enum(['library', 'glossary', 'ebook']).optional(),
})
const glossary = z.strictObject({ term: query, limit: limit.default(5) })
const passage = z
  .strictObject({
    source_id: field,
    start: z.number().int().positive().default(1),
    end: z.number().int().positive().optional(),
  })
  .refine(({ start, end }) => end === undefined || (end >= start && end - start < 60))

type Log = {
  endpoint: string
  timestamp: string
  args: unknown
  mode: string
  hits: number
  filtered: number
  blocked: number
  latencyMs: number
  status: number
}
type Session = { reader: ReturnType<ReturnType<typeof openCorpus>['session']>; logs: Log[]; label?: string }
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const missing = () => json({ error: 'Not found' }, 404)
const invalid = () => json({ error: 'Invalid request' }, 400)

export function serve(corpus: ReturnType<typeof openCorpus>, port: number, adminKey?: string) {
  const sessions = new Map<string, Session>()
  const tokens = new Map<string, Session>()
  return Bun.serve({
    hostname: '127.0.0.1',
    port,
    maxRequestBodySize: 65536,
    error: () => json({ error: 'Request failed' }, 500),
    async fetch(req, server) {
      const { pathname, hostname } = new URL(req.url)
      const auth = req.headers.get('authorization')
      const logs = /^\/sessions\/([^/]+)\/logs$/.exec(pathname)
      if (pathname === '/sessions' || logs) {
        const local =
          server.requestIP(req)?.address === '127.0.0.1' &&
          ['localhost', '127.0.0.1'].includes(hostname) &&
          !auth &&
          !req.headers.has('origin') &&
          !req.headers.has('x-forwarded-for') &&
          !req.headers.has('forwarded')
        if (adminKey ? auth !== 'Bearer ' + adminKey : !local) return json({ error: 'Unauthorized' }, 401)
        if (logs && req.method === 'GET') {
          const session = sessions.get(logs[1])
          return session ? json({ label: session.label, logs: session.logs }) : missing()
        }
        if (logs || req.method !== 'POST') return missing()
        const input = rules.safeParse(await req.json().catch(() => null))
        if (!input.success) return invalid()
        const sessionId = crypto.randomUUID()
        const token = crypto.randomUUID()
        const session = { reader: corpus.session(input.data), logs: [], label: input.data.label }
        sessions.set(sessionId, session)
        tokens.set(token, session)
        return json({ sessionId, token })
      }

      const session = auth?.startsWith('Bearer ') && tokens.get(auth.slice(7))
      if (!session) return json({ error: 'Unauthorized' }, 401)
      const started = performance.now()
      const log: Log = {
        endpoint: pathname,
        timestamp: new Date().toISOString(),
        args: null,
        mode: 'invalid',
        hits: 0,
        filtered: 0,
        blocked: 1,
        latencyMs: 0,
        status: 500,
      }
      async function run(session: Session) {
        if (req.method !== 'POST') return missing()
        const args = await req.json().catch(() => null)
        log.args = args
        if (pathname === '/v1/passage') {
          log.mode = 'passage'
          const parsed = passage.safeParse(args)
          if (!parsed.success) return invalid()
          const { source_id, start, end } = parsed.data
          const result = session.reader.passage(source_id, start, end ?? start + 59)
          if (!result) {
            log.filtered = 1
            return missing()
          }
          log.hits = 1
          return json(result)
        }
        if (pathname === '/v1/glossary') {
          log.mode = 'glossary'
          const parsed = glossary.safeParse(args)
          if (!parsed.success) return invalid()
          const { hits, filtered } = session.reader.glossary(parsed.data.term, parsed.data.limit)
          log.filtered = filtered
          log.hits = hits.length
          return hits.length ? json({ hits }) : missing()
        }
        if (pathname !== '/v1/search') return missing()
        const parsed = search.safeParse(args)
        if (!parsed.success) return invalid()
        const { query, limit, kind } = parsed.data
        const { hits, filtered, mode } = await session.reader.search(query, limit, kind)
        Object.assign(log, { mode, hits: hits.length, filtered })
        return json({ mode, hits })
      }
      try {
        const response = await run(session)
        log.status = response.status
        log.blocked = Number(!response.ok)
        return response
      } finally {
        log.latencyMs = performance.now() - started
        session.logs.push(log)
      }
    },
  })
}

if (import.meta.main) {
  const server = serve(openCorpus(), Number(process.env.PORT || 3211), process.env.EVAL_API_ADMIN_KEY)
  console.log('OPS eval API listening on', server.url.href)
}
