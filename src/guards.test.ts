import { expect, test } from 'bun:test'
import { costMeter, dailyBudget, readJson, reserve } from './server/guards'

test('estimate includes all steps, generated titles and multiple search queries', () => {
  const meter = costMeter(Date.UTC(2026, 11, 31))
  meter.title({ inputTokens: 1000, outputTokens: 100 })
  meter.step({ inputTokens: 1000, outputTokens: 200 }, { webSearchQueries: ['a', 'b'] })
  meter.step({ inputTokens: 2000, outputTokens: 100 }, null)
  expect(meter.charge(true)).toBe(31775)
  expect(meter.charge(false)).toBe(reserve)
  meter.step({}, undefined)
  expect(meter.charge(true)).toBe(reserve)
  expect(dailyBudget('100')).toBe(100_000_000)
  expect(dailyBudget('300')).toBe(300_000_000)
  expect(dailyBudget('999')).toBe(300_000_000)
  expect(dailyBudget('0')).toBe(0)
  expect(() => dailyBudget('oops')).toThrow()
})

test('bounded JSON counts actual UTF-8 bytes', async () => {
  const request = () => new Request('https://example.org/', { method: 'POST', body: '"🎵"' })
  expect(await readJson(request(), 6)).toBe('🎵')
  expect(await readJson(request(), 5)).toBeNull()
})

test('chat sessions expire and are scoped to the visitor', async () => {
  const { issueSession, validSession, sameOriginJson } = await import('./server/network')
  const old = process.env.PA_NETWORK_SECRET
  process.env.PA_NETWORK_SECRET = crypto.randomUUID()
  try {
    const id = crypto.randomUUID()
    const headers = new Headers()
    issueSession(id, headers, true)
    const cookie = headers.get('set-cookie')!
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('Secure')
    const url = 'https://example.org/api/chat'
    const request = new Request(url, {
      headers: { cookie: cookie.split(';')[0], 'content-type': 'application/json', origin: 'https://example.org' },
    })
    expect(validSession(request, id)).toBe(true)
    expect(validSession(request, crypto.randomUUID())).toBe(false)
    expect(validSession(new Request(url), id)).toBe(false)
    expect(sameOriginJson(request)).toBe(true)
    request.headers.set('origin', 'https://other.example.org')
    expect(sameOriginJson(request)).toBe(false)
    const clock = Date.now
    try {
      Date.now = () => clock() + 86400001
      expect(validSession(request, id)).toBe(false)
    } finally {
      Date.now = clock
    }
  } finally {
    if (old === undefined) delete process.env.PA_NETWORK_SECRET
    else process.env.PA_NETWORK_SECRET = old
  }
})

test('Flash 3.8 pricing switches at the 2027 boundary without changing auxiliary charges', () => {
  const meter = costMeter(Date.UTC(2027, 0, 1))
  meter.step({ inputTokens: 1000, outputTokens: 200 }, { webSearchQueries: ['a'] })
  meter.title({ inputTokens: 1000, outputTokens: 100 })
  meter.inkling({ inputTokens: 1000, outputTokens: 100 })
  expect(meter.charge(true)).toBe(17800)
})
