import { expect, test } from 'bun:test'
import { assessCoverage } from './server/coverage'
import { costMeter } from './server/guards'

test('only outstanding lesson goals go to Decisions 2 and only covered choices count', async () => {
  const original = globalThis.fetch
  const key = process.env.GEMINI_API_KEY
  const signal = new AbortController().signal
  const meter = costMeter()
  let calls = 0
  try {
    process.env.GEMINI_API_KEY = 'fixture'
    globalThis.fetch = (async (url, init) => {
      expect(String(url)).toBe('https://generativelanguage.googleapis.com/v1beta/decisions')
      const body = JSON.parse(String(init?.body))
      expect(body.model).toBe('gemini-decision-2')
      expect(Object.keys(body.questions)).toEqual(['goal_1', 'goal_3'])
      if (++calls === 2) return new Response(null, { status: 503 })
      return Response.json({
        answers: {
          goal_1: { type: 'choice', choice: 'covered' },
          goal_3: { type: 'choice', choice: 'pending' },
          goal_8: { type: 'choice', choice: 'covered' },
        },
        usage: { total_input_tokens: 501 },
      })
    }) as typeof fetch
    expect(await assessCoverage('claims', 'Worked example', signal, meter, [0, 2])).toEqual([1])
    expect(await assessCoverage('claims', 'Unavailable', signal, meter, [0, 2])).toEqual([])
    expect(await assessCoverage('claims', 'Complete', signal, meter, [0,1,2,3])).toEqual([])
    expect(await assessCoverage('claims', '  ', signal, meter)).toEqual([])
    expect(calls).toBe(2)
    meter.step({ inputTokens: 0, outputTokens: 0 }, undefined)
    expect(meter.charge(true)).toBe(51)
  } finally {
    globalThis.fetch = original
    if (key === undefined) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = key
  }
})
