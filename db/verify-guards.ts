import './require-local'
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { db } from '../src/server/db'
import { usage } from '../src/server/quota'
import { AdmissionError, dailyBudget, dailyMessages, rate, reserve, settle } from '../src/server/guards'

const sql = db()
const network = randomUUID()
const owner = randomUUID()
const visitors = [owner, ...Array.from({ length: 6 }, () => randomUUID())]
// Test on an unused future day so live quotas are unaffected.
const date = new Date(Date.UTC(3000 + Math.floor(Math.random() * 4000), 0, 1))
const day = date.toISOString().slice(0, 10)
const claim = async (visitor: string) => {
  const run = randomUUID()
  try {
    const result = await usage(visitor, network, true, date, run)
    assert.ok(result.allowed)
    return run
  } catch (error) {
    if (error instanceof AdmissionError) return error.kind
    throw error
  }
}
const clear = () => sql`delete from ai_spend where fingerprint=${network}`
try {
  delete process.env.PA_DAILY_BUDGET_USD
  assert.equal(dailyBudget(), 300_000_000)
  assert.equal(dailyMessages, 10_000)
  const [exists] = await sql`select 1 from ai_spend where day=${day}`
  assert.ok(!exists)
  for (const [count, amount] of [
    [dailyMessages - 1, 1],
    [1, dailyBudget() - reserve],
  ]) {
    await sql`insert into ai_spend(run,day,visitor,fingerprint,micro_usd)
      select gen_random_uuid(),${day},${owner},${network},${amount} from generate_series(1,${count}::int)`
    const results = await Promise.all(visitors.map(claim))
    assert.equal(results.filter((r) => r === 'budget').length, visitors.length - 1)
    await clear()
  }
  const personal = await Promise.all([claim(owner), claim(owner), claim(owner)])
  assert.equal(personal.filter((r) => r === 'busy').length, 1)
  const shared = await Promise.all(visitors.slice(1).map(claim))
  assert.equal(shared.filter((r) => r === 'busy').length, 4)
  const done = personal.find((r) => r !== 'busy')!
  await settle(done, 1234)
  await settle(done, 50)
  const [charge] = await sql`select micro_usd from ai_spend where run=${done}`
  assert.equal(Number(charge.micro_usd), 1234)
  assert.notEqual(await claim(owner), 'busy')
  const [total] = await sql`select used from network_usage where fingerprint=${network}`
  assert.equal(total.used, 7)
  for (const [lane, maximum] of [
    ['chat', 10],
    ['people', 40],
    ['analytics', 20],
  ] as const) {
    const batch = (id: string, count: number) => Promise.all(Array.from({ length: count }, () => rate(network, lane, id)))
    const one = await batch(owner, maximum + 1)
    assert.equal(one.filter((r) => r.allowed).length, maximum)
    const two = await batch(visitors[1], maximum)
    assert.ok(two.every((r) => r.allowed))
    const three = await batch(visitors[2], maximum)
    assert.equal(three.filter((r) => r.allowed).length, maximum / 2 - 1)
    assert.equal((await rate(network, lane, visitors[3])).allowed, false)
    assert.equal((await rate(network + '-other', lane, owner)).allowed, false)
    assert.equal((await rate(network + '-other', lane, visitors[4])).allowed, true)
  }
  assert.ok((await rate(network, 'history')).allowed)
  console.log('Verified concurrent admission at 10,000 messages and $300, rollback, active slots, settlement and burst limits')
} finally {
  await clear()
  await sql`delete from request_rate where fingerprint in ${sql([network, network + '-other', ...visitors])}`
  await sql`delete from network_usage where fingerprint=${network}`
  await sql`delete from daily_usage where visitor in ${sql(visitors)}`
  await sql.end()
}
