import { afterEach, expect, spyOn, test } from 'bun:test'
import { inspect } from './discord'

const guild = '834150982811123782'
const real = globalThis.fetch
afterEach(() => {
  globalThis.fetch = real
  delete process.env.DISCORD_GUILD_ID
})

// Answers each request for the server list in turn, and records the token it carried.
function discord(...answers: (Response | Error)[]) {
  const tokens: string[] = []
  globalThis.fetch = (async (input, init) => {
    if (String(input) === 'https://discord.com/api/v10/users/@me')
      return Response.json({ id: '1', username: 'nelly', global_name: 'Nelly', avatar: 'abc' })
    expect(String(input)).toBe('https://discord.com/api/v10/users/@me/guilds')
    tokens.push(new Headers(init?.headers).get('authorization')!)
    const answer = answers.shift()!
    if (answer instanceof Error) throw answer
    return answer
  }) as typeof fetch
  return tokens
}
const token = async (renew: boolean) => (renew ? 'new' : 'old')
const guilds = (...ids: string[]) => Response.json(ids.map((id) => ({ id, name: 'Server' })))

test('a member of the server is found with their name', async () => {
  const tokens = discord(guilds('1', guild))
  expect(await inspect(token)).toEqual({ kind: 'found', member: true, name: 'Nelly', avatar: 'abc' })
  expect(tokens).toEqual(['Bearer old'])
})

test('someone in other servers, or none, is not a member', async () => {
  discord(guilds('1', '2'), guilds())
  expect(await inspect(token)).toMatchObject({ kind: 'found', member: false })
  expect(await inspect(token)).toMatchObject({ kind: 'found', member: false })
})

test('the server is configurable', async () => {
  process.env.DISCORD_GUILD_ID = '42'
  discord(guilds('42'), guilds(guild))
  expect(await inspect(token)).toMatchObject({ member: true })
  expect(await inspect(token)).toMatchObject({ member: false })
})

test('a rejected token is renewed once before asking for a new connection', async () => {
  const tokens = discord(new Response(null, { status: 401 }), guilds(guild))
  expect(await inspect(token)).toMatchObject({ kind: 'found', member: true })
  expect(tokens).toEqual(['Bearer old', 'Bearer new'])

  discord(new Response(null, { status: 401 }), new Response(null, { status: 401 }))
  expect(await inspect(token)).toEqual({ kind: 'reconnect' })
  discord(new Response(null, { status: 401 }))
  expect(await inspect(async (renew) => (renew ? undefined : 'old'))).toEqual({ kind: 'reconnect' })
})

test('a connection without permission to list servers must be made again', async () => {
  discord(new Response(null, { status: 403 }))
  expect(await inspect(token)).toEqual({ kind: 'reconnect' })
})

test('a rate limit says how long to wait and never decides membership', async () => {
  discord(new Response(null, { status: 429, headers: { 'retry-after': '1.2' } }), new Response(null, { status: 429, headers: { 'retry-after': '99999' } }))
  expect(await inspect(token)).toEqual({ kind: 'busy', retryAfter: 2 })
  expect(await inspect(token)).toEqual({ kind: 'busy', retryAfter: 900 })
})

test('an outage or an unexpected answer never decides membership', async () => {
  const log = spyOn(console, 'error').mockImplementation(() => {})
  try {
    discord(new Response(null, { status: 503 }), new Error('offline'), Response.json({ message: 'no' }))
    for (let i = 0; i < 3; i++) expect(await inspect(token)).toEqual({ kind: 'busy', retryAfter: 0 })
  } finally {
    log.mockRestore()
  }
})
