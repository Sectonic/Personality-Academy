import './require-local'
import assert from 'node:assert/strict'
import { db } from '../src/server/db'

// Queries the live Supermemory namespace through the running server.
const sql = db()
const base = 'http://127.0.0.1:3210/api/typing/'
const admin = process.env.TYPING_API_ADMIN_KEY
const sessions: string[] = []
type Hit = { type: string; sourceId: string; kind: string; title: string; similarity: number; text: string }

async function call(path: string, token?: string, data?: unknown, status = 200) {
  const response = await fetch(base + path, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(data),
  })
  assert.equal(response.status, status, path)
  return response.json()
}
async function session(data: object) {
  const result = await call('sessions', admin, { label: 'verify-supermemory', ...data })
  sessions.push(result.sessionId)
  return result as { sessionId: string; token: string }
}
const search = (token: string, query: string, extra = {}) =>
  call('search', token, { query, backend: 'supermemory', limit: 12, ...extra }) as Promise<{
    backend: string
    hits: Hit[]
  }>

async function general() {
  const { token, sessionId } = await session({})
  const query = 'Observer vs Decider human needs'
  const { backend, hits } = await search(token, query, { kind: 'library' })
  assert.equal(backend, 'supermemory')
  assert.deepEqual([...new Set(hits.map((hit) => hit.type))].sort(), ['chunk', 'memory'])
  for (const hit of hits) {
    assert(hit.sourceId.startsWith('library:') && hit.kind === 'library')
    assert(hit.title && hit.text && hit.similarity > 0)
  }
  await call('passage', token, { sourceId: hits[0].sourceId, end: 5 })
  // A short query also matches when the server has no embedding key and uses full-text search.
  const local = await call('search', token, { query: 'Observer Decider', kind: 'library' })
  assert(!('backend' in local) && local.hits[0].source_id && local.hits[0].snippet)
  const { logs } = await call('sessions/' + sessionId + '/logs', admin)
  assert.deepEqual(
    logs.map((row: { backend: string; hits: number }) => [row.backend, row.hits]),
    [
      ['supermemory', hits.length],
      ['postgres', 1],
      ['postgres', local.hits.length],
    ],
  )
  return { query, types: hits.map((hit) => hit.type).join(' '), first: hits[0] }
}

// The second query avoids the blocked name, so results reach the server and must be filtered there.
async function subject(name: string, indirect: string) {
  const [open, held] = await Promise.all([session({}), session({ subjectName: name })])
  const named = (hit: Hit) => (hit.title + '\n' + hit.text).toLowerCase().includes(name.toLowerCase())
  const [exposed, direct, filtered] = await Promise.all([
    search(open.token, name),
    search(held.token, name),
    search(held.token, indirect),
  ])
  assert(exposed.hits.some(named), 'Supermemory should hold documents naming ' + name)
  assert.equal(direct.hits.length, 0)
  assert(filtered.hits.length)
  const ids = filtered.hits.map((hit) => hit.sourceId)
  const leaks = await sql`select id from kb_sources where id=any(${ids}::text[])
    and strpos(lower(title || ' ' || regexp_replace(body,'\s+',' ','g')),${name.toLowerCase()})>0`
  assert.equal(filtered.hits.filter(named).length + leaks.length, 0)
  const { logs } = await call('sessions/' + held.sessionId + '/logs', admin)
  assert.equal(logs.length, 2)
  assert(logs.every((row: { backend: string }) => row.backend === 'supermemory'))
  const audit = (query: string) => logs.find((row: { args: { query: string } }) => row.args.query === query)
  assert.equal(audit(name).blocked, true)
  assert(audit(indirect).filtered > 0, 'The indirect query should have hit the filter')
  const count = (hits: Hit[]) => ({
    memory: hits.filter((hit) => hit.type === 'memory').length,
    chunk: hits.filter((hit) => hit.type === 'chunk').length,
  })
  return {
    name,
    unrestrictedNaming: count(exposed.hits.filter(named)),
    direct: { ...count(direct.hits), blocked: audit(name).blocked },
    indirect: { query: indirect, ...count(filtered.hits), leaks: 0, filtered: audit(indirect).filtered },
  }
}

try {
  const results = await Promise.all([
    general(),
    subject('Cal Newport', 'Newport deep work focus'),
    subject('Alec Baldwin', 'Baldwin actor interview'),
  ])
  console.log(JSON.stringify(results, null, 2))
} finally {
  await sql`delete from typing_sessions where id=any(${sessions}::uuid[])`
  await sql.end()
}
