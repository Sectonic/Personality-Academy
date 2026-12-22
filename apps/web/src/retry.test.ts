import { expect, test } from 'bun:test'
import { respond } from './server/agent'
import { type ChatEvent } from './server/turn'

const question = {
  threadId: '11111111-1111-4111-8111-111111111111',
  messages: [{ role: 'user' as const, content: 'From memory only, what is 2 + 2?' }],
}

function sse(content: string) {
  const data = { choices: [{ index: 0, delta: { content }, finish_reason: 'stop' }] }
  return new Response('data: ' + JSON.stringify(data) + '\n\ndata: [DONE]\n\n', {
    headers: { 'content-type': 'text/event-stream' },
  })
}

function sseThenFail(content: string) {
  const encoder = new TextEncoder()
  const data = { choices: [{ index: 0, delta: { content }, finish_reason: null }] }
  return new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(encoder.encode('data: ' + JSON.stringify(data) + '\n\n'))
        controller.enqueue(encoder.encode('data: ' + JSON.stringify({ error: { message: 'provider stream failed' } }) + '\n\n'))
        controller.close()
      },
    }),
    { headers: { 'content-type': 'text/event-stream' } },
  )
}

async function collect(signal: AbortSignal = new AbortController().signal) {
  const saved: { status: string; text: string }[] = []
  const stream = respond(question, signal, async (reply) => {
    saved.push({ status: reply.status, text: reply.text })
  })
  const body = await new Response(stream).text()
  const events: ChatEvent[] = body
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as ChatEvent)
  return { events, saved, text: events.reduce((text, event) => ('reset' in event ? '' : 'text' in event ? text + event.text : text), '') }
}

async function withInkling(run: () => Promise<void>) {
  const original = globalThis.fetch
  const provider = process.env.PA_CHAT_PROVIDER
  const previous = process.env.TINKER_API_KEY
  process.env.PA_CHAT_PROVIDER = 'inkling'
  process.env.TINKER_API_KEY = 'local-test'
  try {
    await run()
  } finally {
    globalThis.fetch = original
    if (provider === undefined) delete process.env.PA_CHAT_PROVIDER
    else process.env.PA_CHAT_PROVIDER = provider
    if (previous === undefined) delete process.env.TINKER_API_KEY
    else process.env.TINKER_API_KEY = previous
  }
}

test('an empty first reply retries once and keeps the second answer', async () => {
  await withInkling(async () => {
    let calls = 0
    globalThis.fetch = (async (_url: RequestInfo | URL) => {
      calls++
      return sse(calls === 1 ? '' : 'Four.')
    }) as typeof fetch
    const { events, saved, text } = await collect()
    expect(calls).toBe(2)
    expect(text).toContain('Four.')
    expect(events.some((event) => 'error' in event)).toBe(false)
    expect(saved).toEqual([{ status: 'done', text: 'Four.' }])
  })
})

test('an error before any output retries once and keeps the second answer', async () => {
  await withInkling(async () => {
    let calls = 0
    globalThis.fetch = (async (_url: RequestInfo | URL) => {
      calls++
      if (calls === 1) throw Error('provider unavailable')
      return sse('Recovered.')
    }) as typeof fetch
    const { events, saved, text } = await collect()
    expect(calls).toBe(2)
    expect(text).toContain('Recovered.')
    expect(events.some((event) => 'error' in event)).toBe(false)
    expect(saved[0]?.status).toBe('done')
  })
})

test('an error after partial output does not retry', async () => {
  await withInkling(async () => {
    let calls = 0
    globalThis.fetch = (async (_url: RequestInfo | URL) => {
      calls++
      return sseThenFail('Partial answer. ')
    }) as typeof fetch
    const { events, saved, text } = await collect()
    expect(calls).toBe(1)
    expect(text).toContain('Partial answer.')
    expect(text).toContain('Ask me to continue.')
    expect(saved[0]?.status).toBe('done')
    expect(events.some((event) => 'done' in event)).toBe(true)
  })
})

test('an aborted request does not retry', async () => {
  await withInkling(async () => {
    const stop = new AbortController()
    let calls = 0
    globalThis.fetch = (async (_url: RequestInfo | URL) => {
      calls++
      stop.abort()
      throw new DOMException('Generation interrupted', 'AbortError')
    }) as unknown as typeof fetch
    const { events, saved } = await collect(stop.signal)
    expect(calls).toBe(1)
    expect(saved[0]?.status).toBe('stopped')
    expect(events.some((event) => 'error' in event)).toBe(false)
  })
})

test('a content-filter stub retries once and keeps the second answer', async () => {
  await withInkling(async () => {
    let calls = 0
    globalThis.fetch = (async (_url: RequestInfo | URL) => {
      calls++
      if (calls === 1) {
        const data = { choices: [{ index: 0, delta: { content: 'Here is the complete' }, finish_reason: 'content_filter' }] }
        return new Response('data: ' + JSON.stringify(data) + '\n\ndata: [DONE]\n\n', {
          headers: { 'content-type': 'text/event-stream' },
        })
      }
      return sse('Consume, Play, Sleep, then Blast last.')
    }) as typeof fetch
    const { events, saved, text } = await collect()
    expect(calls).toBe(2)
    expect(text).toBe('Consume, Play, Sleep, then Blast last.')
    expect(text).not.toContain('Here is the complete')
    expect(events.some((event) => 'reset' in event)).toBe(true)
    expect(saved).toEqual([{ status: 'done', text: 'Consume, Play, Sleep, then Blast last.' }])
  })
})

test('a second content-filter still retries and keeps the third answer', async () => {
  await withInkling(async () => {
    let calls = 0
    globalThis.fetch = (async (_url: RequestInfo | URL) => {
      calls++
      if (calls < 3) {
        const data = { choices: [{ index: 0, delta: { content: 'Here is the complete' }, finish_reason: 'content_filter' }] }
        return new Response('data: ' + JSON.stringify(data) + '\n\ndata: [DONE]\n\n', {
          headers: { 'content-type': 'text/event-stream' },
        })
      }
      return sse('Consume, Play, Sleep, then Blast last.')
    }) as typeof fetch
    const { events, saved, text } = await collect()
    expect(calls).toBe(3)
    expect(text).toBe('Consume, Play, Sleep, then Blast last.')
    expect(events.filter((event) => 'reset' in event)).toHaveLength(2)
    expect(saved).toEqual([{ status: 'done', text: 'Consume, Play, Sleep, then Blast last.' }])
  })
})

test('two failed attempts surface the same interruption error', async () => {
  await withInkling(async () => {
    let calls = 0
    globalThis.fetch = (async (_url: RequestInfo | URL) => {
      calls++
      return sse('')
    }) as typeof fetch
    const { events, saved } = await collect()
    expect(calls).toBe(2)
    expect(saved[0]?.status).toBe('error')
    expect(events).toContainEqual({ error: 'The reply was interrupted. Please try again.' })
  })
})
