import './require-local'
// Runs Discord sign-in, linking and membership checks through the real routes and local Postgres.
// Only Discord's network API is replaced. Run db:migrate and auth-migrate against the database first.
import assert from 'node:assert/strict'
import { randomBytes, randomUUID } from 'node:crypto'
import { discord, installFakeDiscord } from './fake-discord'

const origin = 'http://localhost:3272'
Object.assign(process.env, {
  BETTER_AUTH_URL: origin,
  BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
  DISCORD_CLIENT_ID: 'local-check',
  DISCORD_CLIENT_SECRET: 'local-check',
})
delete process.env.DISCORD_GUILD_ID
installFakeDiscord()

const { db } = await import('../src/server/db')
const { Route } = await import('../src/routes/api.auth.$')
const { discordStanding } = await import('../src/server/discord')
const { claim, deleteAccount } = await import('../src/server/identity')
const { allowance, networkPool, usage } = await import('../src/server/quota')
const { handlers } = Route.options.server as unknown as {
  handlers: Record<'GET' | 'POST', (context: { request: Request }) => Promise<Response>>
}

const standing = async (user: string) => (await discordStanding(user)).standing
const sql = db()
const guild = '834150982811123782'
const domain = randomUUID() + '.example.test'
const snowflake = () => String(BigInt('0x' + randomBytes(7).toString('hex')) + 10n ** 17n)
const person = (name: string, guilds: string[], over: object = {}) => {
  const value = { id: snowflake(), username: name, email: `${name}@${domain}`, verified: true, guilds, ...over }
  discord.people.set(value.id, value)
  return value
}

const address = () => '10.' + [...randomBytes(3)].join('.')
function browser() {
  const jar = new Map<string, string>()
  async function call(path: string, data?: object, headers: Record<string, string> = {}) {
    const response = await handlers[data ? 'POST' : 'GET']({
      request: new Request(origin + '/api/auth/' + path, {
        method: data ? 'POST' : 'GET',
        // A fresh address each time, since Better Auth allows only a few sign-ins from one.
        headers: { origin, 'content-type': 'application/json', 'x-vercel-forwarded-for': address(), cookie: [...jar].map((pair) => pair.join('=')).join('; '), ...headers },
        body: data && JSON.stringify(data),
      }),
    })
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';')
      const at = pair.indexOf('=')
      if (/max-age=0/i.test(cookie)) jar.delete(pair.slice(0, at))
      else jar.set(pair.slice(0, at), pair.slice(at + 1))
    }
    return response
  }
  // Follow the authorization URL as Discord would, returning where the browser ends up.
  async function authorize(start: Response, code: string, denied = false) {
    assert.equal(start.status, 200)
    const url = new URL((await start.json()).url)
    assert.equal(url.origin + url.pathname, 'https://discord.com/api/oauth2/authorize')
    assert.deepEqual(new Set(url.searchParams.get('scope')!.split(' ')), new Set(['identify', 'email', 'guilds']))
    assert.equal(url.searchParams.get('redirect_uri'), origin + '/api/auth/callback/discord')
    const state = url.searchParams.get('state')!
    const back = await call('callback/discord?' + new URLSearchParams({ state, ...(denied ? { error: 'access_denied' } : { code }) }))
    assert.equal(back.status, 302)
    return back.headers.get('location')!
  }
  const signIn = async (code: string, denied = false) =>
    authorize(
      await call('sign-in/social', {
        provider: 'discord',
        callbackURL: '/account?mode=finish&back=%2Fapp',
        errorCallbackURL: '/account?mode=login&back=%2Fapp',
        disableRedirect: true,
      }),
      code,
      denied,
    )
  const link = async (code: string, denied = false) => authorize(await call('link-social', { back: '/app/learn' }), code, denied)
  const status = async () => (await (await call('discord')).json()).account
  const check = async () => {
    await sql`update pa_discord set tried_at=now()-interval '1 minute' where login_id in (select id from pa_login where "userId"=${await user()})`
    return (await call('discord/check', {})).json()
  }
  const user = async (): Promise<string> => (await (await call('get-session')).json()).user.id
  return { call, signIn, link, status, check, user }
}

const age = (user: string, checked: string, tried: string) =>
  sql`update pa_discord set checked_at=now()-${checked}::interval, tried_at=now()-${tried}::interval
    where login_id in (select id from pa_login where "userId"=${user})`

const visitors: string[] = []
const network = randomUUID()
try {
  // Sign up with Discord as a member of the server.
  const member = browser()
  const nelly = person('nelly', ['1', guild], { avatar: '8342729096ea3675442027381ff50dfe' })
  assert.equal(await member.signIn(nelly.id), '/account?mode=finish&back=%2Fapp')
  assert.equal((await member.call('finish', {})).status, 200)
  const account = await member.status()
  assert.deepEqual(account, {
    standing: 'verified',
    name: 'nelly',
    avatar: `https://cdn.discordapp.com/avatars/${nelly.id}/8342729096ea3675442027381ff50dfe.png?size=96`,
    absent: false,
    removable: false,
  })
  const nellyId = await member.user()
  assert.equal(await standing(nellyId), 'verified')
  const [login] = await sql`select "accessToken" as access, "refreshToken" as refresh from pa_login where "userId"=${nellyId}`
  assert.ok(!login.access.includes(nelly.id) && !login.refresh.includes(nelly.id), 'tokens are encrypted at rest')
  // Discord is the only login here, so it cannot be removed.
  const kept = await member.call('discord/unlink', {})
  assert.equal(kept.status, 400)
  assert.equal((await kept.json()).code, 'LAST_LOGIN')
  console.log('Verified Discord sign-up, automatic membership check, encrypted tokens and last-login protection')

  // Cancelled, unverified and missing-email attempts.
  const stranger = browser()
  assert.match(await stranger.signIn('x', true), /^\/account\?mode=login&back=%2Fapp&error=access_denied/)
  const unconfirmed = person('unconfirmed', [guild], { verified: false })
  assert.match(await stranger.signIn(unconfirmed.id), /error=email_not_verified/)
  assert.equal((await sql`select 1 from pa_user where email=${unconfirmed.email}`).length, 0)
  assert.match(await stranger.signIn(person('phone', [], { email: null, verified: false }).id), /error=email_not_found/)
  const junk = discord.guildReads
  const lost = (await stranger.call('callback/discord?state=unknown&code=x')).headers.get('location')!
  assert.ok(lost.startsWith(origin + '/account?mode=login&error='), lost)
  // A signed-in member replaying a bad callback must not reach Discord.
  for (let i = 0; i < 3; i++) await member.call('callback/discord?state=unknown&code=x')
  assert.equal(discord.guildReads, junk)
  console.log('Verified cancelled, unverified, missing-email and expired attempts return to the account page')

  // An existing account linking Discord. Seed a second login so Discord is removable.
  const learner = browser()
  const first = person('learner', [])
  await learner.signIn(first.id)
  const learnerId = await learner.user()
  await sql`update pa_login set "providerId"='google' where "userId"=${learnerId}`
  assert.equal((await learner.status()).standing, 'unlinked')
  assert.equal(await standing(learnerId), 'unlinked')

  assert.equal((await browser().call('link-social', { back: '/app' })).status, 401)
  assert.equal((await browser().call('discord')).status, 401)
  assert.equal((await browser().call('discord/check', {})).status, 401)
  assert.equal((await browser().call('discord/unlink', {})).status, 401)
  for (const path of ['link-social', 'discord/check', 'discord/unlink'])
    assert.equal((await learner.call(path, {}, { origin: 'https://evil.example' })).status, 403)
  for (const path of ['unlink-account', 'get-access-token', 'refresh-token'])
    assert.equal((await learner.call(path, {})).status, 404)

  assert.match(await learner.link(nelly.id), /^\/app\/learn\?settings=discord&error=account_already_linked_to_different_user/)
  assert.match(await learner.link('x', true), /error=access_denied/)
  assert.match(await learner.link(person('other', [guild], { verified: false }).id), /error=email_not_verified/)
  assert.equal((await learner.status()).standing, 'unlinked')

  const second = person('elsewhere', ['1'])
  assert.equal(await learner.link(second.id), '/app/learn?settings=discord')
  assert.deepEqual(await learner.status().then(({ standing, name, avatar, absent }) => ({ standing, name, avatar, absent })), {
    standing: 'linked', name: 'elsewhere', avatar: null, absent: true,
  })
  console.log('Verified linking, ownership conflicts, session and same-origin checks')

  // Join, re-check, leave, and Discord failures.
  second.guilds.push(guild)
  assert.equal((await learner.check()).account.standing, 'verified')
  assert.equal((await (await learner.call('discord/check', {})).json()).problem, 'wait')
  discord.mode = 'limited'
  const limited = await learner.check()
  assert.equal(limited.problem, 'busy')
  assert.equal(limited.account.standing, 'verified')
  discord.mode = 'revoked'
  const refreshes = discord.refreshes
  assert.equal((await learner.check()).problem, undefined)
  assert.equal(discord.refreshes, refreshes + 1)
  await sql`update pa_login set "accessTokenExpiresAt"=now()-interval '1 hour' where "userId"=${learnerId} and "providerId"='discord'`
  assert.equal((await learner.check()).problem, undefined)
  assert.equal(discord.refreshes, refreshes + 2)
  discord.mode = 'dead'
  const dead = await learner.check()
  assert.equal(dead.problem, 'reconnect')
  assert.equal(dead.account.standing, 'verified')
  // Three days of failing checks ends the larger allowance.
  await sql`update pa_discord set failed_at=now()-interval '4 days' where login_id in (select id from pa_login where "userId"=${learnerId})`
  assert.equal(await standing(learnerId), 'linked')
  discord.mode = 'ok'
  assert.equal(await learner.link(second.id), '/app/learn?settings=discord')
  assert.equal((await learner.status()).standing, 'verified')
  second.guilds.length = 0
  assert.equal((await learner.check()).account.standing, 'linked')
  console.log('Verified re-check, rate limits, token refresh, reconnecting, lapse and leaving')

  // An old answer is refreshed after the response, once, however many requests arrive.
  second.guilds.push(guild)
  assert.equal((await learner.check()).account.standing, 'verified')
  const settle = async (reads: number) => {
    for (let i = 0; i < 100 && discord.guildReads < reads; i++) await Bun.sleep(20)
    await Bun.sleep(100)
  }
  await age(learnerId, '23 hours', '23 hours')
  let reads = discord.guildReads
  assert.equal(await standing(learnerId), 'verified')
  await settle(reads + 1)
  assert.equal(discord.guildReads, reads)
  second.guilds.length = 0
  await age(learnerId, '10 days', '10 days')
  reads = discord.guildReads
  assert.deepEqual(new Set(await Promise.all(Array.from({ length: 5 }, () => standing(learnerId)))), new Set(['verified']))
  await settle(reads + 1)
  assert.equal(discord.guildReads, reads + 1)
  assert.equal(await standing(learnerId), 'linked')
  // Someone away for days keeps their allowance while their first check runs, and if it is rate limited.
  second.guilds.push(guild)
  assert.equal((await learner.check()).account.standing, 'verified')
  await age(learnerId, '10 days', '10 days')
  discord.mode = 'limited'
  reads = discord.guildReads
  assert.equal(await standing(learnerId), 'verified')
  assert.equal(await standing(learnerId), 'verified')
  await settle(reads + 1)
  assert.equal(await standing(learnerId), 'verified')
  discord.mode = 'ok'
  // Signing in does not wait on a stalled token endpoint.
  await sql`update pa_login set "accessTokenExpiresAt"=now()-interval '1 hour' where "userId"=${learnerId} and "providerId"='discord'`
  await age(learnerId, '1 hour', '1 hour')
  discord.mode = 'stalled'
  const began = performance.now()
  assert.equal((await learner.call('finish', {})).status, 200)
  assert.ok(performance.now() - began < 8000, 'finish is bounded')
  assert.equal(await standing(learnerId), 'verified')
  discord.mode = 'ok'
  console.log('Verified background refresh, idle members and bounded sign-in')

  // Two accounts racing to link one Discord: the database lets only one have it.
  const rivals = [browser(), browser()]
  for (const [i, rival] of rivals.entries()) {
    await rival.signIn(person('rival' + i, []).id)
    await sql`update pa_login set "providerId"='google' where "userId"=${await rival.user()}`
  }
  const prize = person('prize', [guild])
  await Promise.allSettled(rivals.map((rival) => rival.link(prize.id)))
  assert.equal((await sql`select 1 from pa_login where "accountId"=${prize.id}`).length, 1)
  console.log('Verified one Discord cannot be linked twice at once')

  // Allowances against the real counters, on a future day so live usage is untouched.
  const now = new Date(Date.UTC(3000 + Math.floor(Math.random() * 4000), 0, 1))
  const spend = async (cap: number, tries: number) => {
    const visitor = randomUUID()
    visitors.push(visitor)
    const results = await Promise.all(Array.from({ length: tries }, () => usage(visitor, network, true, now, undefined, cap)))
    return results.filter((result) => result.allowed).length
  }
  const verified = allowance(true, 'verified')
  assert.equal(await spend(allowance(false), 30), 20)
  assert.equal(await spend(allowance(true, 'linked'), 60), 50)
  assert.equal(await spend(allowance(true, 'unlinked'), 60), 50)
  assert.equal(await spend(50, 60), 5) // 125 for the network
  assert.equal(await spend(verified, 210), 200) // A member is not stopped by that network.
  assert.equal(await spend(verified, 210), 200)
  assert.equal(await spend(verified, 210), 100) // 500 for its members
  // One Discord identity has one day, whichever account it is on.
  const { member: identity } = await discordStanding(learnerId)
  assert.ok(identity && !identity.includes(second.id))
  const moved = randomUUID()
  const other = randomUUID()
  visitors.push(moved, other)
  const charge = (visitor: string) =>
    Promise.all(Array.from({ length: 210 }, () => usage(visitor, moved, true, now, undefined, verified, identity)))
  assert.equal((await charge(moved)).filter((result) => result.allowed).length, 200)
  assert.equal((await charge(other)).filter((result) => result.allowed).length, 0)
  const spent = await usage(other, moved, false, now, undefined, verified, identity)
  assert.deepEqual([spent.usage.used, spent.usage.networkBlocked], [200, false])
  await sql`delete from network_usage where fingerprint in ${sql([identity, networkPool(moved, 200).key])}`

  const blocked = await usage(randomUUID(), network, false, now, undefined, verified)
  assert.deepEqual([blocked.usage.limit, blocked.usage.networkBlocked], [200, true])

  // Merging guest history must never hand back messages a member already used.
  const [{ owner }] = await sql`insert into pa_owner(user_id) values (${learnerId}) on conflict(user_id) do update set user_id=excluded.user_id returning owner`
  const guest = randomUUID()
  visitors.push(owner, guest)
  await sql`insert into daily_usage(visitor,day,used) values (${owner},'2999-01-01',120),(${guest},'2999-01-01',10)`
  await claim({ id: owner, user: learnerId, email: first.email!, guest })
  assert.equal((await sql`select used from daily_usage where visitor=${owner}`)[0].used, 120)
  await sql`delete from pa_claimed where guest=${guest}`
  console.log('Verified 20, 50 and 200 message allowances with separate 125 and 500 network pools')

  // Unlinking and deleting remove what was stored.
  assert.equal((await (await learner.call('discord/unlink', {})).json()).account.standing, 'unlinked')
  assert.equal(await standing(learnerId), 'unlinked')
  const [session] = await sql`select id from pa_auth_session where "userId"=${nellyId}`
  assert.equal(await deleteAccount(nellyId, session.id), true)
  const [left] = await sql`select count(*)::int as n from pa_discord where login_id not in (select id from pa_login)`
  assert.equal(left.n, 0)
  assert.equal((await sql`select 1 from pa_login where "accountId"=${nelly.id}`).length, 0)
  console.log('Verified unlinking and account deletion')
} finally {
  await sql`delete from network_usage where fingerprint in ${sql([networkPool(network, 50).key, networkPool(network, 200).key])}`
  if (visitors.length) await sql`delete from daily_usage where visitor in ${sql(visitors)}`
  await sql`delete from pa_auth_rate where key like '10.%'`
  await sql`delete from pa_owner where user_id in (select id from pa_user where email like ${'%@' + domain})`
  await sql`delete from pa_user where email like ${'%@' + domain}`
  await sql.end()
}
process.exit(0)
