import { checkpoint } from './server/inkling'
import { expect, test } from 'bun:test'
import { respond } from './server/agent'
import { type ChatEvent } from './server/turn'

// Exercise the SDK loop with deterministic Inkling responses and no external requests.
test('a rejected quiz returns to Inkling while the successful diagram stays in the response', async () => {
  const original = globalThis.fetch
  const provider = process.env.PA_CHAT_PROVIDER
  process.env.PA_CHAT_PROVIDER = 'inkling'
  const previous = process.env.TINKER_API_KEY
  process.env.TINKER_API_KEY = 'local-test'
  const exercise = {
    steps: [{ observation: 'An observation', question: 'Which?', options: ['A', 'B'], answer: 'B', why: 'Reason' }],
    read: 'Takeaway',
  }
  const steps = [
    [
      { functionCall: { name: 'showTypes', args: { subjects: ['PBCS'] } } },
      { functionCall: { name: 'practice', args: { steps: [] } } },
    ],
    [{ functionCall: { name: 'practice', args: exercise } }],
    [{ text: 'Diagram\n<!--visual-->\nQuiz\n<!--visual-->' }],
  ]
  let calls = 0
  globalThis.fetch = (async (_url: RequestInfo | URL) => {
    const parts = steps[calls++]
    if (!parts) throw Error('Unexpected request')
    const delta =
      'text' in parts[0]
        ? { content: parts[0].text }
        : {
            tool_calls: parts.map((p, index) => {
              if (!('functionCall' in p)) throw Error('Unexpected part')
              return {
                index,
                id: 'call-' + calls + '-' + index,
                type: 'function',
                function: { name: p.functionCall.name, arguments: JSON.stringify(p.functionCall.args) },
              }
            }),
          }
    const data = { choices: [{ index: 0, delta, finish_reason: 'content' in delta ? 'stop' : 'tool_calls' }] }
    return new Response('data: ' + JSON.stringify(data) + '\n\ndata: [DONE]\n\n', {
      headers: { 'content-type': 'text/event-stream' },
    })
  }) as typeof fetch
  try {
    const body = {
      threadId: crypto.randomUUID(),
      messages: [{ role: 'user' as const, content: 'A diagram and a quiz' }],
    }
    const saved: string[] = []
    const stream = respond(body, new AbortController().signal, async (reply) => {
      saved.push(reply.status)
    })
    const events: ChatEvent[] = (await new Response(stream).text())
      .trim()
      .split('\n')
      .map((s) => JSON.parse(s))
    expect(calls).toBe(3)
    expect(events.some((e) => 'notice' in e && e.notice.includes('exercise'))).toBe(true)
    expect(events.flatMap((e) => ('visual' in e ? [e.visual.kind] : []))).toEqual(['types', 'practice'])
    expect(saved).toEqual(['done'])
  } finally {
    globalThis.fetch = original
    if (provider === undefined) delete process.env.PA_CHAT_PROVIDER
    else process.env.PA_CHAT_PROVIDER = provider
    if (previous === undefined) delete process.env.TINKER_API_KEY
    else process.env.TINKER_API_KEY = previous
  }
})

test('memory mode sends the selected checkpoint the evaluated sampling controls and no tools', async () => {
  const original = globalThis.fetch
  const provider = process.env.PA_CHAT_PROVIDER
  process.env.PA_CHAT_PROVIDER = 'inkling'
  const previous = process.env.TINKER_API_KEY
  process.env.TINKER_API_KEY = 'test-only'
  const requests: Record<string, unknown>[] = []
  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    requests.push(JSON.parse(String(init?.body)))
    const data = { choices: [{ index: 0, delta: { content: 'A direct answer.' }, finish_reason: 'stop' }] }
    return new Response('data: ' + JSON.stringify(data) + '\n\ndata: [DONE]\n\n', {
      headers: { 'content-type': 'text/event-stream' },
    })
  }) as typeof fetch
  try {
    const stream = respond(
      {
        threadId: crypto.randomUUID(),
        messages: [{ role: 'user', content: 'From memory only, check the OPS glossary for Sleep.' }],
      },
      new AbortController().signal,
      async () => {},
    )
    const body = await new Response(stream).text()
    expect(requests).toHaveLength(1)
    expect(requests[0].model).toBe(process.env.TINKER_MODEL?.trim() || checkpoint)
    expect(requests[0].temperature).toBe(0.3)
    expect(requests[0].reasoning_effort).toBe(0.1)
    expect(requests[0].tools ?? []).toEqual([])
    expect(body).toContain('answer.')
  } finally {
    globalThis.fetch = original
    if (provider === undefined) delete process.env.PA_CHAT_PROVIDER
    else process.env.PA_CHAT_PROVIDER = provider
    if (previous === undefined) delete process.env.TINKER_API_KEY
    else process.env.TINKER_API_KEY = previous
  }
})
