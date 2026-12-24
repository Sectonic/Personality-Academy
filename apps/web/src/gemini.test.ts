import { expect, test } from 'bun:test'
import { roster } from './type-claims'
import { allTypes } from './codec'
import { ORDERS, codeOf, orderCode } from './ops'
import { respond } from './server/agent'
import { labelCodes, refusal } from './server/gemini'
import { decideTitle } from './server/titles'

test('all 16 Animal stacks are labelled in any case and spelling', () => {
  for (const order of ORDERS) {
    const code = orderCode(order)
    const labelled = 'OPS Animals ' + code
    const [a, b, c, d] = order
    for (const written of [code, code.toLowerCase(), a + b.toLowerCase() + code.slice(2).toLowerCase(), `${a}${b}/${c}/${d}`, `${a}${b} ${c} ${d}`, `${a}${b}-${c}-${d}`, `${a}${b}, ${c}, ${d}`, `${a}${b} / ${c} (${d})`])
      for (const cased of [written, written.toLowerCase()]) expect(labelCodes(`what does ${cased} mean?`)).toBe(`what does ${labelled} mean?`)
    const start = `${a}${b}/${c}`
    expect(labelCodes(`i am ${start.toLowerCase()}`)).toBe('i am OPS Animals ' + start)
  }
})

test('all 512 codes are labelled and written properly, with a Social Type kept', () => {
  for (const type of allTypes().values()) {
    const code = codeOf(type)
    for (const written of [code, code.toLowerCase(), code.toLowerCase().replace(/[ /()]/g, ''), code.toLowerCase().replace(/[/()]/g, ' ').trim()])
      expect(labelCodes(`i am ${written}`)).toBe('i am OPS type ' + code)
    expect(labelCodes(`save ${code.toLowerCase()} #3, please`)).toBe(`save OPS type ${code} #3, please`)
  }
})

test('a code is found inside punctuation, several to a message, and only once', () => {
  const said = 'Is `mf ti/ne cp/s(b)` or (FF Ti/Se CS/P(B)) closer?\nI like cp/b.'
  const labelled = 'Is `OPS type MF Ti/Ne CP/S(B)` or (OPS type FF Ti/Se CS/P(B)) closer?\nI like OPS Animals CP/B.'
  expect(labelCodes(said)).toBe(labelled)
  expect(labelCodes(labelled)).toBe(labelled)
  // Only the Animals of an impossible or partial code are certain. The rest stays as it was said.
  expect(labelCodes('mf ti/te cp/s(b)')).toBe('mf ti/te OPS Animals CP/S(B)')
  expect(labelCodes('mf cp/s(b)')).toBe('mf OPS Animals CP/S(B)')
})

test('ordinary words, abbreviations and links are left exactly as they are', () => {
  for (const text of [
    '', 'My PC is slow, and that is BS.', 'pc s', 'i am cp', 'CP', 'the SB/BS debate', 'bp 120/80', 'cs/pb', 'cpsb', 'CPSB',
    'Mfg. notes: Tinea, Senior, Finesse.', 'She said: pcs, bps and cps/s.', 'https://example.com/cp/s', 'cp/s/b.txt', 'a.cp/s(b)', 'cp/c(s)', 'cp/s2',
    'Ti/Ne and Fi/Se', 'MF Ti/Ne', 'INTP', 'Consume, Play and Sleep', '{"animals":"CPSB"}',
  ]) expect(labelCodes(text)).toBe(text)
})

test('a very long message is read quickly', () => {
  const started = performance.now()
  for (const piece of ['cp ', 'cp' + ' '.repeat(400), 'mf ti/ne ', 'cp/s (', 'mftine']) labelCodes(piece.repeat(Math.ceil(25_000 / piece.length)))
  expect(performance.now() - started).toBeLessThan(500)
})

// Answers as Gemini does, and keeps what it was sent.
async function withGemini<T>(answer: object, run: () => Promise<T>) {
  const original = globalThis.fetch
  const env = { PA_CHAT_PROVIDER: process.env.PA_CHAT_PROVIDER, GEMINI_API_KEY: process.env.GEMINI_API_KEY }
  Object.assign(process.env, { PA_CHAT_PROVIDER: 'gemini', GEMINI_API_KEY: 'test-only' })
  const sent: { contents: { role: string; parts: { text?: string }[] }[]; systemInstruction?: unknown }[] = []
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)))
    return String(url).includes('stream')
      ? new Response('data: ' + JSON.stringify(answer) + '\n\n', { headers: { 'content-type': 'text/event-stream' } })
      : Response.json(answer)
  }) as typeof fetch
  try {
    return { sent, result: await run() }
  } finally {
    globalThis.fetch = original
    for (const [name, value] of Object.entries(env))
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
  }
}
const says = (text: string) => ({ candidates: [{ content: { role: 'model', parts: [{ text }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } })
const chat = () => ({
  threadId: crypto.randomUUID(),
  messages: [
    { role: 'user' as const, content: 'i am mf ti/ne cp/s(b)' },
    { role: 'assistant' as const, content: 'Your code is mf ti/ne cp/s(b).' },
    { role: 'user' as const, content: 'what does mf ti/ne cp/s(b) mean?' },
  ],
})

test('only the request to Gemini is changed: not the conversation, the reply or what is saved', async () => {
  const body = chat()
  const before = structuredClone(body)
  let saved = ''
  const { sent, result } = await withGemini(says('It means cp/s(b).'), () =>
    new Response(respond(body, new AbortController().signal, async (reply) => void (saved = reply.text))).text(),
  )
  expect(sent[0].contents.map((message) => message.parts.map((part) => part.text).join(''))).toEqual([
    'i am OPS type MF Ti/Ne CP/S(B)',
    'Your code is mf ti/ne cp/s(b).',
    'what does OPS type MF Ti/Ne CP/S(B) mean?',
  ])
  expect(body).toEqual(before)
  expect(result).not.toContain('OPS type')
  expect(saved).toBe('It means cp/s(b).')
})

test('a chat title is asked for the same way', async () => {
  const question = 'i am mf ti/ne cp/s(b)'
  const { sent } = await withGemini(says('{"title":"My OPS type"}'), () =>
    decideTitle({ title: 'New chat', opening: question, recent: [{ question, answer: '' }] }, new AbortController().signal),
  )
  expect(JSON.stringify(sent[0].contents)).toContain('i am OPS type MF Ti/Ne CP/S(B)')
})

test('a refused prompt is logged with its reason and none of its words', async () => {
  const original = console.error
  const logged: unknown[][] = []
  console.error = (...entry) => void logged.push(entry)
  try {
    await withGemini({ promptFeedback: { blockReason: 'PROHIBITED_CONTENT' } }, () =>
      new Response(respond(chat(), new AbortController().signal, async () => undefined, undefined, undefined, async () => roster([]))).text(),
    )
  } finally {
    console.error = original
  }
  expect(logged.length).toBeGreaterThan(0)
  expect(logged.at(-1)![1]).toMatchObject({ message: 'Blocked: input PROHIBITED_CONTENT', model: 'gemini-3.8-flash' })
  for (const [, entry] of logged.slice(0, -1)) expect(entry).toMatchObject({ blocked: 'input PROHIBITED_CONTENT' })
  expect(JSON.stringify(logged)).not.toMatch(/cp\/s|what does|test-only/i)
  expect(refusal({ finishReason: 'content-filter', rawFinishReason: 'RECITATION' })).toBe('output RECITATION')
  expect(refusal({ finishReason: 'content-filter', providerMetadata: { google: { promptFeedback: { blockReason: 'some words' } } } })).toBe('input unknown')
  expect(refusal({ finishReason: 'stop', rawFinishReason: 'STOP' })).toBeUndefined()
})
