import { expect, test } from 'bun:test'
import { parseType } from './codec'
import type { SavedType, SavedTypes, TypeStatus } from './contracts'
import { accountMarker, typeMarker } from './inline'
import { fullCode, keepsEarlier } from './ops'
import { createSavedType } from './saved-type'
import { respond } from './server/agent'
import type { AgentTypeEdit } from './server/saved-type'
import { replyText, type ChatEvent, type Viewer } from './server/turn'

const FIRST = 'MF Ti/Ne CP/S(B) #3'
const SECOND = 'FF Ti/Se CS/P(B)'
const has = (code: string, use = true): SavedType => ({ type: parseType(code)!, use })

// One account in memory, with the same rule as the database: a chat keeps the first type it meets.
// db/verify.ts checks that rule itself against Postgres.
function account(saved: SavedType | null = null) {
  const types: SavedTypes = { saved, kept: saved }
  const edits: AgentTypeEdit[] = []
  const editType = async (change: AgentTypeEdit) => {
    edits.push(change)
    types.saved = change.action === 'clear' ? null : { type: change.code, use: types.saved?.use ?? types.kept?.use ?? true }
    types.kept ??= types.saved
    return { ...types }
  }
  const status = (kept: SavedType | null): TypeStatus => {
    if (!kept) return { status: 'unsaved' }
    const since = keepsEarlier(types) ? { since: types.saved ? ('changed' as const) : ('removed' as const) } : {}
    return kept.use ? { status: 'on', type: kept.type, ...since } : { status: 'off', ...since }
  }
  return {
    edits,
    types,
    here: (): Viewer => ({ saved: status(types.kept), editType }),
    nextChat: (): Viewer => ({ saved: status(types.saved), editType }),
  }
}

type Call = { name: string; args: object }
// A refused call comes back as plain words instead of a result.
const readResult = (text: string) => (text.startsWith('{') ? JSON.parse(text) : { refused: text })
type Request = {
  tools?: { function: { name: string; parameters: { properties?: Record<string, unknown> } } }[]
  messages: { role: string; content: unknown }[]
}

// One question. The model answers each request with the next reply: words, or a tool to call.
async function turn(viewer: Viewer, ...replies: (string | Call)[]) {
  const original = globalThis.fetch
  const env = { PA_CHAT_PROVIDER: process.env.PA_CHAT_PROVIDER, TINKER_API_KEY: process.env.TINKER_API_KEY }
  Object.assign(process.env, { PA_CHAT_PROVIDER: 'inkling', TINKER_API_KEY: 'test-only' })
  const requests: Request[] = []
  globalThis.fetch = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const reply = replies[requests.length]
    requests.push(JSON.parse(String(init?.body)))
    if (reply === undefined) throw Error('Unexpected request')
    const words = typeof reply === 'string'
    const delta = words
      ? { content: reply }
      : { tool_calls: [{ index: 0, id: 'call-' + requests.length, type: 'function', function: { name: reply.name, arguments: JSON.stringify(reply.args) } }] }
    return new Response('data: ' + JSON.stringify({ choices: [{ index: 0, delta, finish_reason: words ? 'stop' : 'tool_calls' }] }) + '\n\ndata: [DONE]\n\n', {
      headers: { 'content-type': 'text/event-stream' },
    })
  }) as typeof fetch
  try {
    let personalized: boolean | undefined
    const stream = respond(
      { threadId: crypto.randomUUID(), messages: [{ role: 'user', content: 'About my type' }] },
      new AbortController().signal,
      async ({ details }) => void (personalized = details?.personalized),
      undefined,
      viewer,
    )
    const events: ChatEvent[] = (await new Response(stream).text()).trim().split('\n').map((line) => JSON.parse(line))
    const results = requests.at(-1)!.messages.filter((message) => message.role === 'tool').map((message) => String(message.content))
    return {
      result: results.length ? readResult(results.at(-1)!) : undefined,
      told: JSON.stringify(requests[0].messages[0]),
      tools: requests[0].tools!.map((each) => each.function),
      changed: events.filter((event) => 'savedType' in event).length,
      failed: events.some((event) => 'notice' in event && !!event.notice),
      text: replyText(events),
      personalized,
    }
  } finally {
    globalThis.fetch = original
    for (const [name, value] of Object.entries(env))
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
  }
}
const set = (code: string): Call => ({ name: 'setSavedType', args: { code } })
const clear: Call = { name: 'clearSavedType', args: {} }

test('a guest saves, changes and deletes nothing, and is offered a free account', async () => {
  for (const call of [set(FIRST), clear]) {
    const { result, told, changed, text } = await turn({ saved: { status: 'guest' } }, call, 'You need a free account first.\n\n' + accountMarker)
    expect(result.status).toBe('needs_account')
    expect(result.next).toContain(accountMarker)
    expect(told).toContain(accountMarker)
    expect(changed).toBe(0)
    expect(text).toContain(accountMarker)
  }
  // When it is not known who is asking, nothing is written and no account is offered.
  const { result, changed } = await turn({}, set(FIRST), 'I can’t reach that.')
  expect(result.status).toBe('unavailable')
  expect(result.next).not.toContain(accountMarker)
  expect(changed).toBe(0)
})

test('a first type is saved and counts in this chat at once', async () => {
  const mine = account()
  const { result, changed, personalized } = await turn(mine.here(), set('mf ti/ne cp/s(b) #3'), 'Saved.')
  expect(result).toMatchObject({ status: 'saved', savedType: FIRST, startsWith: 'this_chat', myTypeSwitch: 'on' })
  expect(changed).toBe(1)
  expect(personalized).toBe(true)
  const after = await turn(mine.here(), 'You lead with Ti.')
  expect(after.told).toContain('MF Ti/Ne CP/S(B), with Social Type 3')
  expect(after.told).not.toContain(typeMarker)
})

test('a changed type is saved now, and starts with the next chat', async () => {
  const mine = account(has(FIRST))
  const { result, changed } = await turn(mine.here(), set(SECOND), 'Saved for your next chat.')
  expect(result).toMatchObject({ status: 'saved', savedType: SECOND, startsWith: 'next_chat' })
  expect(changed).toBe(1)
  expect(fullCode(mine.types.saved!.type)).toBe(SECOND)
  const here = await turn(mine.here(), 'Still the first.')
  expect(here.told).toContain('Their type is MF Ti/Ne CP/S(B)')
  expect(here.told).toContain('saved a different type')
  expect(here.told).not.toContain('Their type is ' + SECOND)
  const next = await turn(mine.nextChat(), 'The second.')
  expect(next.told).toContain('Their type is ' + SECOND)
})

test('a deleted type is gone from the account now, and from the next chat on', async () => {
  const mine = account(has(FIRST))
  const { result, changed } = await turn(mine.here(), clear, 'Removed.')
  expect(result).toMatchObject({ status: 'removed', startsWith: 'next_chat' })
  expect(changed).toBe(1)
  expect(mine.types.saved).toBeNull()
  const here = await turn(mine.here(), 'Still the first.')
  expect(here.told).toContain('Their type is MF Ti/Ne CP/S(B)')
  expect(here.told).toContain('removed the saved type')
  expect((await turn(mine.nextChat(), 'None saved.')).told).toContain('have NOT saved a type')
  // Asking again is told apart only where there is nothing to keep.
  expect((await turn(account().here(), clear, 'Nothing was saved.')).result.status).toBe('nothing_saved')
})

test('a code that is not one legal type is turned away before anything is written', async () => {
  for (const code of ['INTP', 'MF Ti/Ne', 'MF Ti/Te CP/S(B)', 'MF Ti/Ne SP/C(B)', 'MF Ti/Ne CP/S(B) #5', '', 'x'.repeat(500)]) {
    const mine = account(has(FIRST))
    const { result, changed, failed } = await turn(mine.here(), set(code), 'That is not a complete type code.')
    expect(result.status).toBe('invalid_code')
    expect(result.next).toContain('Nothing was changed')
    expect(mine.edits).toEqual([])
    expect(changed).toBe(0)
    // It is an answer to give, not a lookup to announce as failed.
    expect(failed).toBe(false)
  }
})

test('a write that fails is never reported as saved', async () => {
  const editType = async () => { throw Error('database down') }
  for (const call of [set(FIRST), clear]) {
    const { result, changed, personalized } = await turn({ saved: { status: 'unsaved' }, editType }, call, 'That did not save.')
    expect(result.status).toBe('failed')
    expect(changed).toBe(0)
    expect(personalized).toBeUndefined()
  }
})

test('nothing the model can call turns “My type” on or off', async () => {
  const mine = account(has(FIRST, false))
  const { tools, result, told } = await turn(mine.here(), { name: 'setSavedType', args: { code: SECOND, use: true } }, 'I can’t do that.')
  const inputs = (name: string) => Object.keys(tools.find((each) => each.name === name)!.parameters.properties ?? {})
  expect(tools.map((each) => each.name).filter((name) => /type/i.test(name)).sort()).toEqual(['clearSavedType', 'decodeType', 'setSavedType', 'showTypes'])
  expect(inputs('setSavedType')).toEqual(['code'])
  expect(inputs('clearSavedType')).toEqual([])
  expect(told).toContain('You cannot turn “My type” on or off')
  // An extra field is refused outright.
  expect(mine.edits).toEqual([])
  expect(result.refused).toBeDefined()
  // Changing the type, or deleting it and saving another, leaves the switch off.
  const changed = await turn(mine.here(), set(SECOND), 'Saved.')
  expect(changed.result.myTypeSwitch).toBe('off')
  await turn(mine.here(), clear, 'Removed.')
  expect((await turn(mine.here(), set(SECOND), 'Saved.')).result.myTypeSwitch).toBe('off')
})

test('the page follows the chat on screen, and its switch still works for a type only that chat keeps', async () => {
  const original = globalThis.fetch
  const server: { saved: SavedType | null; chats: Record<string, SavedType> } = { saved: has(SECOND), chats: { old: has(FIRST) } }
  globalThis.fetch = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const thread = new URL(String(url), 'http://localhost').searchParams.get('thread')
    const change = init?.body && JSON.parse(String(init.body))
    if (change?.action === 'clear') server.saved = null
    if (change?.action === 'use') server.chats.old = { ...server.chats.old, use: change.use }
    return Response.json({ saved: server.saved, kept: (thread && server.chats[thread]) || null })
  }) as typeof fetch
  try {
    const store = createSavedType()
    await store.load('old')
    expect(keepsEarlier(store.getState())).toBe(true)
    await store.edit({ action: 'clear' })
    expect(store.getState()).toMatchObject({ saved: null, kept: { use: true } })
    const press = store.edit({ action: 'use', use: false })
    expect(store.getState().kept?.use).toBe(false)
    await press
    expect(store.getState().kept?.use).toBe(false)
    // Leaving the chat leaves its type behind at once.
    const left = store.load('new')
    expect(store.getState().kept).toBeNull()
    await left
    expect(store.getState()).toMatchObject({ saved: null, kept: null, status: 'ready' })
  } finally {
    globalThis.fetch = original
  }
})
