import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { readFile, rm } from 'node:fs/promises'
import { db } from '../src/server/db'
import { allowance, usage } from '../src/server/quota'
import { beginTurn } from '../src/server/chats'

const url = process.env.BETTER_AUTH_URL!
assert.match(url, /^http:\/\/localhost:\d+$/)
assert.ok(process.env.PA_AUTH_TEST_DIR && !process.env.VERCEL)
assert.ok(['localhost', '127.0.0.1'].includes(new URL(process.env.DATABASE_URL!).hostname))
const email = randomUUID() + '@example.test',
  password = randomUUID()
const file = process.env.PA_AUTH_TEST_DIR + '/' + createHash('sha256').update(email).digest('hex')
const sql = db()
function browser() {
  const jar = new Map<string, string>()
  async function call(path: string, data?: object, expected = 200) {
    const res = await fetch(url + '/api/' + path, {
      method: data ? 'POST' : 'GET',
      headers: {
        origin: url,
        'content-type': 'application/json',
        cookie: [...jar].map(([k, v]) => k + '=' + v).join('; '),
      },
      body: JSON.stringify(data),
    })
    for (const c of res.headers.getSetCookie()) {
      const pair = c.split(';')[0],
        i = pair.indexOf('=')
      jar.set(pair.slice(0, i), pair.slice(i + 1))
    }
    const body = await res.json().catch(() => ({}))
    assert.equal(res.status, expected, path + ' ' + res.status + ' ' + (body?.code ?? ''))
    return body
  }
  return { jar, call }
}
const a = browser(),
  b = browser(),
  old = browser()
const thread = randomUUID(),
  duplicate = randomUUID(),
  regular = randomUUID()
try {
  assert.equal((await a.call('usage')).limit, 20)
  await a.call('type', undefined, 401)
  await a.call('type', { action: 'save', code: 'MF Ti/Ne CP/S(B)' }, 401)
  const guest = a.jar.get('pa_visitor')!
  old.jar.set('pa_visitor', guest)
  await (
    await beginTurn(guest, thread, 'lesson', undefined, { kind: 'lesson', id: 'claims', covered: [] })
  )({ text: 'ok', status: 'done', details: { covered: [0, 1] } })
  await sql`insert into daily_usage(visitor,day,used) values (${guest},(now() at time zone 'UTC')::date,20)`
  const rejected = await usage(guest, randomUUID(), true, new Date(), undefined, allowance(false))
  assert.equal(rejected.allowed, false)
  assert.equal(rejected.usage.used, 20)
  await a.call('auth/sign-up/email', { name: 'Tester', email, password })
  const otp = await readFile(file, 'utf8')
  await a.call('auth/finish', {}, 401)
  await a.call('auth/email-otp/verify-email', { email, otp: otp === '000000' ? '111111' : '000000' }, 400)
  await a.call('auth/email-otp/verify-email', { email, otp })
  await a.call('auth/finish', {})
  const saved = await a.call('usage')
  assert.equal(saved.email, email)
  assert.equal(saved.limit, 50)
  assert.equal(saved.used, 20)
  assert.equal((await old.call('threads')).threads.length, 0)
  assert.equal((await a.call('type')).saved, null)
  await a.call('type', { action: 'save', code: 'MF Ti/Te CP/S(B)' }, 400)
  assert.equal((await a.call('type', { action: 'save', code: 'MF Ti/Ne CP/S(B) #3' })).saved.use, true)
  assert.equal((await a.call('type', { action: 'use', use: false })).saved.use, false)
  // Removing the type leaves it in the chat that started with it, and nowhere else.
  await a.call('type', { action: 'use', use: true })
  await a.call('type?thread=' + thread, { action: 'clear' })
  const { saved: gone, kept } = await a.call('type?thread=' + thread)
  assert.deepEqual([gone, kept.type.order, kept.type.social, kept.use], [null, 'CPSB', 3, true])
  assert.deepEqual(await a.call('type?thread=' + randomUUID()), { saved: null, kept: null })
  await a.call('type', { action: 'save', code: 'MF Ti/Ne CP/S(B) #3' })
  await a.call('type', { action: 'use', use: false })
  await old.call('type', undefined, 401)
  await b.call('usage')
  const second = b.jar.get('pa_visitor')!
  await (
    await beginTurn(second, duplicate, 'other lesson', undefined, { kind: 'lesson', id: 'claims', covered: [] })
  )({ text: 'also ok', status: 'done', details: { covered: [2] } })
  await (
    await beginTurn(second, regular, 'example')
  )({ text: 'reply', status: 'done' })
  await b.call('auth/sign-in/email', { email, password })
  assert.equal((await b.call('auth/finish', {})).redirects[duplicate], thread)
  // A second device sees the same type and the same choice.
  const { saved: elsewhere } = await b.call('type')
  assert.deepEqual([elsewhere.type.order, elsewhere.type.social, elsewhere.use], ['CPSB', 3, false])
  const page = await b.call('threads')
  assert.equal(page.threads[0].id, regular)
  assert.equal(page.threads[1].id, thread)
  assert.deepEqual(page.threads[1].entry.covered, [0, 1, 2])
  await a.call('auth/sign-out', {})
  assert.equal((await a.call('threads')).threads.length, 0)
  assert.equal((await b.call('threads')).threads.length, 2)
  await a.call('auth/email-otp/request-password-reset', { email })
  const replacement = randomUUID()
  await a.call('auth/email-otp/reset-password', { email, otp: await readFile(file, 'utf8'), password: replacement })
  await a.call('auth/sign-in/email', { email, password: replacement })
  assert.equal((await a.call('threads')).threads.length, 2)
  assert.equal((await b.call('threads')).threads.length, 0)
  await old.call('auth/delete-account', { confirm: true }, 401)
  await a.call('auth/delete-account', {}, 400)
  const [{ owner }] = await sql`select owner from pa_owner join pa_user on user_id=id where email=${email}`
  await sql`insert into chat_share(visitor,thread,title,turns) values (${owner},${regular},'test','[]')`
  await b.call('auth/sign-in/email', { email, password: replacement })
  await a.call('auth/delete-account', { confirm: true, email: 'different@example.test' }, 403)
  await sql`update pa_auth_session set "createdAt"=now()-interval '2 days'
    where id=${(await b.call('auth/get-session')).session.id}`
  await b.call('auth/delete-account', { confirm: true, email }, 403)
  assert.equal((await a.call('threads')).threads.length, 2)
  await a.call('auth/delete-account', { confirm: true, email })
  assert.equal((await b.call('threads')).threads.length, 0)
  assert.equal((await sql`select 1 from pa_user where email=${email}
    union all select 1 from pa_owner where owner=${owner}
    union all select 1 from chat_thread where visitor=${owner}
    union all select 1 from chat_turn where visitor=${owner}
    union all select 1 from chat_share where visitor=${owner}
    union all select 1 from user_type where visitor=${owner}
    union all select 1 from daily_usage where visitor=${owner}`).length, 0)
  console.log('Verified account deletion, shared link removal and session revocation')
  console.log(
    'Verified signup, transfer, usage, second device, lesson progress, guest isolation, merging, reset, session revocation and sign-out',
  )
} finally {
  await rm(file, { force: true })
  await sql`delete from chat_thread where id in (${thread},${regular},${duplicate})`
  await sql`delete from daily_usage where visitor in (select owner from pa_owner where user_id in (select id from pa_user where email=${email})) or visitor=${old.jar.get('pa_visitor') ?? null}`
  await sql`delete from user_type where visitor in (select owner from pa_owner where user_id in (select id from pa_user where email=${email}))`
  await sql`delete from pa_owner where user_id in (select id from pa_user where email=${email})`
  await sql`delete from pa_user where email=${email}`
  await sql.end()
}
