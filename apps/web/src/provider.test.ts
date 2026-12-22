import { expect, test } from 'bun:test'
import {
  chatMode,
  decisionModel,
  flashLiteModel,
  flashModel,
  geminiChoiceDecision,
  geminiLanguageModel,
  geminiProviderOptions,
  usesGateway,
} from './server/provider'

test('chat and usage default to Gemini without Tinker credentials', () => {
  expect(flashModel).toBe('gemini-3.8-flash')
  expect(flashLiteModel).toBe('gemini-3.1-flash-lite')
  expect(decisionModel).toBe('gemini-decision-2')
  expect(chatMode({ GEMINI_API_KEY: 'test' })).toBe('gemini')
  expect(chatMode({ PA_CHAT_PROVIDER: 'gemini', GEMINI_API_KEY: 'test' })).toBe('gemini')
  expect(chatMode({ TINKER_API_KEY: 'test' })).toBe('local')
  expect(chatMode({ PA_CHAT_PROVIDER: 'inkling', TINKER_API_KEY: 'test' })).toBe('inkling')
  expect(chatMode({ PA_CHAT_PROVIDER: 'inkling', GEMINI_API_KEY: 'test' })).toBe('local')
})

test('route Gemini through AI Gateway on Vercel and keep a direct Google fallback locally', () => {
  expect(usesGateway({})).toBe(false)
  expect(usesGateway({ GEMINI_API_KEY: 'test' })).toBe(false)
  expect(usesGateway({ VERCEL: '1' })).toBe(true)
  expect(usesGateway({ AI_GATEWAY_API_KEY: 'gateway' })).toBe(true)
  expect(usesGateway({ VERCEL_OIDC_TOKEN: 'oidc' })).toBe(true)

  const local = geminiLanguageModel(flashModel, { GEMINI_API_KEY: 'test' })
  expect(typeof local).toBe('object')
  expect(local).toMatchObject({ modelId: flashModel })

  expect(geminiLanguageModel(flashModel, { VERCEL: '1', GEMINI_API_KEY: 'test' })).toBe('google/gemini-3.8-flash')
  expect(geminiLanguageModel(flashLiteModel, { AI_GATEWAY_API_KEY: 'gateway' })).toBe('google/gemini-3.1-flash-lite')
  expect(geminiProviderOptions(undefined, { GEMINI_API_KEY: 'test' })).toBeUndefined()
  expect(geminiProviderOptions({ google: { thinkingConfig: { thinkingLevel: 'minimal' } } }, { GEMINI_API_KEY: 'test' })).toEqual({
    google: { thinkingConfig: { thinkingLevel: 'minimal' } },
  })
  expect(geminiProviderOptions(undefined, { VERCEL: '1', GEMINI_API_KEY: 'test' })).toEqual({
    gateway: { only: ['google'], byok: { google: [{ apiKey: 'test' }] } },
  })
})

test('gateway decisions call Gemini Decision 2 through AI Gateway with Google BYOK', async () => {
  const original = globalThis.fetch
  const previous = {
    VERCEL: process.env.VERCEL,
    GEMINI_API_KEY: process.env.GEMINI_API_KEY,
    AI_GATEWAY_API_KEY: process.env.AI_GATEWAY_API_KEY,
  }
  const bodies: unknown[] = []
  try {
    process.env.VERCEL = '1'
    process.env.GEMINI_API_KEY = 'fixture'
    process.env.AI_GATEWAY_API_KEY = 'gateway'
    globalThis.fetch = (async (url, init) => {
      const headers = new Headers(init?.headers)
      bodies.push({
        url: String(url),
        model: headers.get('ai-model-id') ?? headers.get('x-model-id') ?? '',
        body: JSON.parse(String(init?.body ?? '{}')),
      })
      return Response.json({
        answers: { drift: { type: 'choice', choice: 'rename', probabilities: { keep: 0.1, rename: 0.9 } } },
        usage: { inputTokens: 12, outputTokens: 0, totalTokens: 12 },
        warnings: [],
      })
    }) as typeof fetch
    const result = await geminiChoiceDecision(
      'topic',
      {
        drift: {
          instructions: 'Did the topic change?',
          criteria: { keep: 'same topic', rename: 'new topic' },
        },
      },
      new AbortController().signal,
    )
    expect(result).toEqual({ answers: { drift: 'rename' }, inputTokens: 12 })
    expect(bodies).toHaveLength(1)
    const call = bodies[0] as { url: string; model: string; body: Record<string, unknown> }
    expect(call.url).toContain('ai-gateway.vercel.sh')
    expect(call.model).toContain('google/gemini-decision-2')
    expect(JSON.stringify(call.body)).toContain('"only":["google"]')
    expect(JSON.stringify(call.body)).toContain('"apiKey":"fixture"')
  } finally {
    globalThis.fetch = original
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
  }
})
