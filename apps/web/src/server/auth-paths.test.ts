import { expect, test } from 'bun:test'
import { forwards, linkRequest } from './auth-paths'
import { sameOriginJson } from './network'

const all = { email: true, google: true, discord: true }

test('only listed account endpoints are reachable, each by its own method', () => {
  for (const [method, path] of [['POST', 'link-social'], ['POST', 'sign-in/social'], ['GET', 'callback/discord'], ['GET', 'get-session']])
    expect(forwards(method, path, all)).toBe(true)
  for (const [method, path] of [
    ['GET', 'link-social'],
    ['POST', 'callback/discord'],
    ['POST', 'unlink-account'],
    ['POST', 'get-access-token'],
    ['POST', 'refresh-token'],
    ['GET', 'account-info'],
    ['GET', 'list-accounts'],
    ['POST', 'update-user'],
    ['POST', 'link-social/'],
    ['GET', 'constructor'],
  ])
    expect(forwards(method, path, all)).toBe(false)
})

test('an endpoint is closed while its sign-in method is not configured', () => {
  const without = { ...all, discord: false, email: false }
  expect(forwards('POST', 'link-social', without)).toBe(false)
  expect(forwards('GET', 'callback/discord', without)).toBe(false)
  expect(forwards('POST', 'sign-up/email', without)).toBe(false)
  expect(forwards('GET', 'callback/google', without)).toBe(true)
})

const url = 'https://personality.academy/api/auth/link-social'
const link = (headers: Record<string, string>, body: object = {}) =>
  new Request(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })

test('linking refuses requests from other sites', () => {
  expect(sameOriginJson(link({ origin: 'https://personality.academy', 'sec-fetch-site': 'same-origin' }))).toBe(true)
  expect(sameOriginJson(link({ origin: 'https://evil.example' }))).toBe(false)
  expect(sameOriginJson(link({ 'sec-fetch-site': 'cross-site' }))).toBe(false)
  expect(sameOriginJson(link({ 'content-type': 'text/plain' }))).toBe(false)
})

test('linking keeps the session and nothing else the browser sent', async () => {
  const request = link({ cookie: 'session=1' }, { provider: 'google', idToken: { token: 'x' }, scopes: ['bot'] })
  const next = linkRequest(request, '/app/learn')
  expect(next.headers.get('cookie')).toBe('session=1')
  expect(await next.json()).toEqual({
    provider: 'discord',
    callbackURL: '/app/learn?settings=discord',
    errorCallbackURL: '/app/learn?settings=discord',
    disableRedirect: true,
  })
  expect((await linkRequest(request, 'https://evil.example').json()).callbackURL).toBe('/app?settings=discord')
})
