import { checkpoint } from './server/inkling'
import { expect, test } from 'bun:test'
import { respond } from './server/agent'
import { parseType } from './codec'
import { roster } from './type-claims'
import type { Listed } from './type-claims'
import { replyText, replyVisuals, type ChatEvent, type Viewer } from './server/turn'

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

type Request = { model: string; temperature: number; reasoning_effort: number; tool_choice?: unknown; tools?: { function: { name: string; parameters: { properties: object } } }[]; messages: { role: string; content: string }[] }

// Answers each request with the next reply: words, or the tools to call.
async function converse(content: string, replies: (string | { name: string; args: object }[])[], viewer?: Viewer, listed: Listed[] = []) {
  const original = globalThis.fetch
  const env = { PA_CHAT_PROVIDER: process.env.PA_CHAT_PROVIDER, TINKER_API_KEY: process.env.TINKER_API_KEY }
  Object.assign(process.env, { PA_CHAT_PROVIDER: 'inkling', TINKER_API_KEY: 'test-only' })
  const requests: Request[] = []
  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const reply = replies[requests.length]
    requests.push(JSON.parse(String(init?.body)))
    if (reply === undefined) throw Error('Unexpected request')
    const delta = typeof reply === 'string' ? { content: reply }
      : { tool_calls: reply.map(({ name, args }, index) => ({ index, id: `call-${requests.length}-${index}`, type: 'function', function: { name, arguments: JSON.stringify(args) } })) }
    const data = { choices: [{ index: 0, delta, finish_reason: typeof reply === 'string' ? 'stop' : 'tool_calls' }] }
    return new Response('data: ' + JSON.stringify(data) + '\n\ndata: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } })
  }) as typeof fetch
  try {
    const saved: { status: string; visuals: number }[] = []
    const stream = respond({ threadId: crypto.randomUUID(), messages: [{ role: 'user', content }] }, new AbortController().signal,
      async (reply) => void saved.push({ status: reply.status, visuals: reply.visuals?.length ?? 0 }), undefined, viewer, async () => roster(listed))
    const events: ChatEvent[] = (await new Response(stream).text()).trim().split('\n').map((line) => JSON.parse(line))
    return { requests, saved, events, text: replyText(events), visuals: replyVisuals(events) }
  } finally {
    globalThis.fetch = original
    for (const [name, value] of Object.entries(env))
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
  }
}
const mine: Viewer = { saved: { status: 'on', type: parseType('FF Fe/Se PC/B(S) #4')! } }

test('the selected checkpoint gets the evaluated sampling controls', async () => {
  const { requests, text } = await converse('What is Sleep?', ['A direct answer.'])
  expect(requests).toHaveLength(1)
  expect(requests[0].model).toBe(process.env.TINKER_MODEL?.trim() || checkpoint)
  expect(requests[0].temperature).toBe(0.3)
  expect(requests[0].reasoning_effort).toBe(0.1)
  expect(text).toBe('A direct answer.')
})

test('the model chooses every tool: no wording forces, hides or answers in place of one', async () => {
  const names: string[][] = []
  for (const said of [
    'Ok I have my type in',
    'Who are my type twins',
    'Show me INTJs',
    'Quiz me on OPS Animals',
    'Check the OPS glossary for Sleep',
    'Text only, from memory. Compare FF Ti/Se CS/P(B) and MF Ti/Ne CP/S(B) side by side.',
  ]) {
    const { requests, text, visuals, saved } = await converse(said, ['Great, I can use it now.'], mine)
    // One request and the model's own words: no lookup of its own and no caption.
    expect(requests).toHaveLength(1)
    expect(text).toBe('Great, I can use it now.')
    expect(visuals).toEqual([])
    expect(saved).toEqual([{ status: 'done', visuals: 0 }])
    expect(requests[0].tool_choice ?? 'auto').toBe('auto')
    names.push(requests[0].tools!.map((tool) => tool.function.name))
    // The search takes the model's own filters. A saved type never locks them.
    const search = requests[0].tools!.find((tool) => tool.function.name === 'searchPeople')!
    expect(Object.keys(search.function.parameters.properties)).toEqual(['name', 'names', 'match', 'display'])
  }
  for (const each of names) expect(each).toEqual(names[0])
  expect(names[0]).toEqual(expect.arrayContaining(['searchPeople', 'decodeType', 'practice', 'searchKnowledge']))
})

test('a card with no words is tried again, and is never saved as done if it still has none', async () => {
  const card = [{ name: 'showTypes', args: { subjects: ['PBCS'] } }]
  for (const nothing of ['', '<!--visual-->']) {
    const failed = await converse('Show PB/C(S)', [card, nothing, card, nothing])
    expect(failed.requests).toHaveLength(4)
    expect(failed.saved).toEqual([{ status: 'error', visuals: 0 }])
    expect(failed.events.some((event) => 'done' in event)).toBe(false)
    expect(failed.events).toContainEqual({ error: 'The reply was interrupted. Please try again.' })
  }
  const recovered = await converse('Show PB/C(S)', [card, '', card, 'Play first.\n<!--visual-->'])
  expect(recovered.saved).toEqual([{ status: 'done', visuals: 1 }])
  expect(recovered.visuals).toHaveLength(1)
})

const listed: Listed[] = [
  { name: 'Ellen DeGeneres', code: 'MM Ne/Fe PC/B(S)', social: null },
  { name: 'Neil Patrick Harris', code: 'MF Ni/Ti SC/P(B)', social: 3 },
]
const guessed = '* **Ellen DeGeneres**: `FM Fe/Se PC/S(B)`, so Fe leads.\n* **Neil Patrick Harris**: `MM Ne/Ti CP/B(S)`\n* **Ricky Martin**: `MF Fe/Se PC/S(B)`'
const shownBefore = (events: ChatEvent[]) => events.flatMap((event) => ('text' in event ? [event.text] : [])).join('')

test('a reply with guessed types is dropped unseen and written again from the directory’s rows', async () => {
  const right = '* **Ellen DeGeneres**: `MM Ne/Fe PC/B(S)`, so Ne leads.\n* **Neil Patrick Harris**: `MF Ni/Ti SC/P(B) #3`\n\nRicky Martin is not in the directory.'
  const { requests, text, events, saved } = await converse('What are all the people in the directory that is gay', [guessed, right], undefined, listed)
  expect(text).toBe(right)
  expect(saved).toEqual([{ status: 'done', visuals: 0 }])
  expect(shownBefore(events)).not.toMatch(/FM Fe|MM Ne\/Ti|MF Fe/)
  // Every person the draft named comes with an exact row, or is said to have none.
  expect(requests).toHaveLength(2)
  const check = requests[1].messages.at(-1)!
  expect(check.role).toBe('user')
  expect(check.content).toContain('{"name":"Ellen DeGeneres","code":"MM Ne/Fe PC/B(S)"},{"name":"Neil Patrick Harris","code":"MF Ni/Ti SC/P(B) #3"}')
  expect(check.content).toContain('Not in the directory: ["Ricky Martin"]')
})

test('a second guess is corrected in place, so no guessed type is ever shown or saved', async () => {
  const { requests, text, events } = await converse('Who is gay in the directory?', [guessed, guessed], undefined, listed)
  expect(requests).toHaveLength(2)
  expect(text).toBe('* **Ellen DeGeneres**: `MM Ne/Fe PC/B(S)`\n* **Neil Patrick Harris**: `MF Ni/Ti SC/P(B)`\n* **Ricky Martin**: no verified type in the OPS directory')
  expect(shownBefore(events)).not.toMatch(/FM Fe|MM Ne\/Ti|MF Fe/)
})

const slipped = 'Two leads.\n\n| Lead | Looks like |\n| --- | --- |\n| :diagram[Oi,De] | Plans |'
const tidy = '::diagram[Oi,De]\n\n| Lead | Looks like |\n| --- | --- |\n| :need[Oi] | Plans |'

test('a figure in a table is caught before it shows, and the reply is written again', async () => {
  const { requests, text, events, saved } = await converse('Compare the leads', [slipped, tidy])
  expect(requests).toHaveLength(2)
  expect(text).toBe(tidy)
  expect(saved).toEqual([{ status: 'done', visuals: 0 }])
  expect(events.some((event) => 'reset' in event)).toBe(true)
  expect(shownBefore(events)).not.toContain(':diagram[Oi,De] | Plans')
  const note = requests[1].messages.at(-1)!
  expect(note.role).toBe('user')
  expect(note.content).toContain('"| :diagram[Oi,De] | Plans |"')
  expect(note.content).toContain('above the table')
})

test('a reply that keeps slipping is rewritten twice, then kept with small marks', async () => {
  const { requests, text, saved } = await converse('Compare the leads', [slipped, slipped, slipped])
  expect(requests).toHaveLength(3)
  expect(text).toBe(slipped)
  expect(saved).toEqual([{ status: 'done', visuals: 0 }])
})

test('a wrong type and a misplaced figure in one draft are both named in one rewrite', async () => {
  const { requests, text } = await converse('Who?', [slipped + '\n\n* **Ellen DeGeneres**: `FM Fe/Se PC/S(B)`', tidy], undefined, listed)
  expect(requests).toHaveLength(2)
  expect(text).toBe(tidy)
  expect(requests[1].messages.at(-1)!.content).toMatch(/Layout check[\s\S]*Directory check|Directory check[\s\S]*Layout check/)
})

test('right types and lessons cost no second request', async () => {
  for (const reply of ['Ellen DeGeneres is `MM Ne/Fe PC/B(S)`.', 'For example, `FF Ni/Te BP/C(S)` leads with Ni.\n\n* **Play**: Oe + De', tidy, '::diagram[Oi,De] ::diagram[Oe,Di]\n\n- ::combine[Oe,De,Play]\n\nIn code: `:diagram[Oi,De]`.']) {
    const { requests, text } = await converse('Tell me more', [reply], undefined, listed)
    expect(requests).toHaveLength(1)
    expect(text).toBe(reply)
  }
})
