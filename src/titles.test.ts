import { expect, test } from 'bun:test'
import { costMeter } from './server/guards'
import { decideTitle } from './server/titles'

test('Decisions gates replacement titles and leaves ambiguous or failed checks alone', async () => {
  const original = globalThis.fetch
  const key = process.env.GEMINI_API_KEY
  const calls: string[] = []
  let probability = 0.84
  try {
    process.env.GEMINI_API_KEY = 'fixture'
    globalThis.fetch = (async (url, init) => {
      if (String(url) === 'https://generativelanguage.googleapis.com/v1beta/decisions') {
        const body = JSON.parse(String(init?.body))
        calls.push(body.model)
        if (probability < 0) return new Response(null, { status: 503 })
        return Response.json({
          answers: { drift: { type: 'noul', noul: probability } },
          usage: { total_input_tokens: 501 },
        })
      }
      calls.push(String(url).split('/models/')[1]?.split(':')[0])
      return Response.json({
        candidates: [
          {
            content: { role: 'model', parts: [{ text: '{"title":"Social Type Distribution"}' }] },
            finishReason: 'STOP',
          },
        ],
        usageMetadata: { promptTokenCount: 100, candidatesTokenCount: 10, totalTokenCount: 110 },
      })
    }) as typeof fetch

    const opening = 'Explain Play and Blast'
    const recent = [opening, 'Count by Social Type', 'Which Social Type is rarest?'].map((question) => ({
      question,
      answer: '',
    }))
    const context = { title: 'Play and Blast', opening, recent }
    const signal = new AbortController().signal
    const meter = costMeter()
    meter.local()
    expect(await decideTitle(context, signal, meter)).toBeUndefined()
    expect(meter.charge(true)).toBe(51)
    probability = 0.98
    expect(await decideTitle({ ...context, recent: recent.slice(0, 2) }, signal)).toBeUndefined()
    expect(await decideTitle(context, signal)).toBe('Social Type Distribution')
    probability = -1
    expect(await decideTitle(context, signal)).toBeUndefined()
    await decideTitle({ ...context, recent: recent.slice(0, 1) }, signal)
    expect(calls).toEqual([
      'gemini-decision-2',
      'gemini-decision-2',
      'gemini-decision-2',
      'gemini-3.1-flash-lite',
      'gemini-decision-2',
      'gemini-3.1-flash-lite',
    ])
  } finally {
    globalThis.fetch = original
    if (key === undefined) delete process.env.GEMINI_API_KEY
    else process.env.GEMINI_API_KEY = key
  }
})
