import './require-local'
import assert from 'node:assert/strict'
import { db } from '../src/server/db'
import { typing } from '../src/server/typing'
import { matcher } from '../src/server/typing-search'

const sql = db()
const base = 'http://localhost:3210/api/typing/'
const admin = process.env.TYPING_API_ADMIN_KEY
const sessions: string[] = []
function request(path: string, token?: string, data?: unknown) {
  return new Request(base + path, {
    method: data === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: JSON.stringify(data),
  })
}
async function call(path: string, token?: string, data?: unknown, status = 200) {
  const response = await fetch(request(path, token, data))
  assert.equal(response.status, status, path)
  return response.json()
}
async function session(data: object) {
  const result = await call('sessions', admin, data)
  sessions.push(result.sessionId)
  return result
}
async function cli(token: string, ...args: string[]) {
  const child = Bun.spawn([process.execPath, '../../node_modules/.bin/ops-kb', ...args, '--json'], {
    env: { OPS_SESSION_TOKEN: token },
    stdout: 'pipe',
    stderr: 'pipe',
  })
  const output = await new Response(child.stdout).text()
  assert.equal(await child.exited, 0)
  return JSON.parse(output)
}

try {
  const [person] = await sql`select id from person limit 1`
  const subject = 'Cal Newport'
  const pattern = matcher({
    subject_name: subject,
    exclude_terms: [],
    exclude_kinds: [],
    exclude_source_ids: [],
  })!
  assert(pattern.test('CAL\nNewport!'))
  assert(!pattern.test('cal calendar California Newport'))
  await call('sessions', 'wrong', {}, 401)
  await call('search', 'wrong', { query: subject }, 401)
  const free = await session({})
  const held = await session({ personId: person.id, excludeTerms: [subject], label: 'verification' })
  const named = await session({ subjectName: subject })
  const result = await cli(free.token, 'search', subject)
  assert(result.hits.length)
  const entry = (await cli(free.token, 'glossary', 'Play')).hits[0]
  assert.equal(entry.kind, 'glossary')
  const excerpt = await cli(free.token, 'passage', entry.source_id, '--start', '1', '--end', '2')
  assert(excerpt.lines.length && excerpt.lines.length <= 2)
  const [bodyOnly] = await sql`select id from kb_sources where title not ilike '%cal newport%'
    and body ilike '%cal newport%' limit 1`
  const [safe] = await sql`select id from kb_sources where body ilike '%California%'
    and body !~* 'cal[[:space:]]+newport' and title not ilike '%cal newport%' limit 1`
  await call('passage', free.token, { sourceId: bodyOnly.id })
  for (const { token } of [held, named]) {
    assert.equal((await call('search', token, { query: subject })).hits.length, 0)
    assert.equal((await call('glossary', token, { term: subject })).hits.length, 0)
    await call('passage', token, { sourceId: bodyOnly.id, start: 1, end: 1 }, 404)
    await call('passage', token, { sourceId: safe.id })
    await call('search', token, { query: '!!!' }, 400)
  }
  const limited = await session({ excludeKinds: ['glossary'], excludeSourceIds: [safe.id] })
  await call('passage', limited.token, { sourceId: safe.id }, 404)
  assert.equal((await call('glossary', limited.token, { term: 'Play' })).hits.length, 0)
  const [sample] = await sql`select embedding::text as vector, source_id from kb_chunks
    where content ilike '%cal newport%' limit 1`
  // Exercise the production handler with a real stored embedding and a simulated provider outage.
  for (const hybrid of [true, false]) {
    const response = await typing(request('search', free.token, { query: subject }), async () => {
      if (!hybrid) throw Error('offline')
      return JSON.parse(sample.vector)
    })
    const data = await response.json()
    assert.equal(data.mode, hybrid ? 'hybrid' : 'fts')
    assert(data.hits.length)
  }
  const denied = await typing(request('search', held.token, { query: 'Newport' }), async () =>
    JSON.parse(sample.vector),
  )
  const filtered = await denied.json()
  assert.equal(filtered.mode, 'hybrid')
  assert(!filtered.hits.some((hit: { source_id: string }) => hit.source_id === sample.source_id))
  const path = 'sessions/' + held.sessionId + '/logs'
  await call(path, held.token, undefined, 401)
  const audit = await call(path, admin)
  assert.equal(audit.session.person_id, person.id)
  assert(!('token_hash' in audit.session))
  assert.deepEqual(
    audit.logs.map((row: { status: number }) => row.status),
    [200, 200, 404, 200, 400, 200],
  )
  assert.equal(audit.logs[2].blocked, true)
  assert.equal(audit.logs[2].args.sourceId, bodyOnly.id)
  assert(audit.logs[5].filtered > 0)
  const unrestricted = await call('sessions/' + free.sessionId + '/logs', admin)
  assert.equal(unrestricted.session.person_id, null)
  assert.equal(unrestricted.logs.length, 6)
  console.log(
    'Verified scoped reads, CLI, audit logs and retrieval modes. Handler timings in ms:',
    unrestricted.logs
      .slice(-2)
      .map((row: { mode: string; latency_ms: number }) => [row.mode, row.latency_ms]),
  )
} finally {
  await sql`delete from typing_sessions where id=any(${sessions}::uuid[])`
  await sql.end()
}
