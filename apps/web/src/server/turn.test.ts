import { expect, test } from 'bun:test'
import { maxSentFiles } from '../attachments'
import type { Attachment, MediaType } from '../attachments'
import { historyBudget, messageMax, tokensOf } from '../limits'
import type { Message } from '../threads'
import { history } from '../transport'
import { readBody } from './guards'
import { planTurn, readConversation, systemPrompt } from './turn'

const threadId = '11111111-1111-4111-8111-111111111111'
const stored = (name: string, mediaType: MediaType, size = 1000) => ({ name, mediaType, size, path: `chat/${'a'.repeat(32)}/${crypto.randomUUID()}.${name.split('.').at(-1)}` })
const image = stored('chart.png', 'image/png')
const notes = stored('notes.md', 'text/markdown')
const send = (content: string, attachments?: object[]) => ({ threadId, messages: [{ role: 'user', content, ...(attachments && { attachments }) }] })
const problem = (value: unknown) => {
  const read = readConversation(value)
  return 'problem' in read ? read.problem : null
}

test('a message can be exactly the limit, and one character more says so', () => {
  expect(messageMax).toBe(25_000)
  expect(problem(send('a'.repeat(messageMax)))).toBeNull()
  expect(problem(send('  ' + 'a'.repeat(messageMax) + '\n'))).toBeNull()
  expect(problem(send('a'.repeat(messageMax + 1)))).toBe('too_long')
})

test('a long message, a large request and a malformed one are three different problems', async () => {
  for (const value of [null, {}, { threadId, messages: [] }, { ...send('Hi'), threadId: 'x' }, send('   '), { threadId, messages: [{ role: 'assistant', content: 'Hi' }] }])
    expect(problem(value)).toBe('invalid_request')
  const request = (body: string) => new Request('https://example.test', { method: 'POST', body })
  expect(await readBody(request('{"a":1}'), 100)).toEqual({ value: { a: 1 } })
  expect(await readBody(request(JSON.stringify('a'.repeat(200))), 100)).toEqual({ problem: 'large' })
  expect(await readBody(request('{"a":'), 100)).toEqual({ problem: 'invalid' })
  // Older messages stay within their budget, whatever a client does.
  const old = (length: number) => ({ threadId, messages: [{ role: 'user', content: 'a'.repeat(length) }, { role: 'user', content: 'Hi' }] })
  expect(problem(old(historyBudget.sent.tokens * 4))).toBeNull()
  expect(problem(old(historyBudget.sent.tokens * 4 + 1))).toBe('invalid_request')
})

test('a message names its files. It never carries them, and a bad reference is refused', () => {
  expect(problem(send('Look', [image, notes]))).toBeNull()
  const rejected: object[] = [
    { ...image, mediaType: 'video/mp4' },
    { ...image, mediaType: 'image/svg+xml' },
    { ...image, data: 'AAAA' },
    { ...image, size: 10_000_001 },
    { ...notes, size: 1_000_001 },
    { ...image, path: undefined },
    { ...image, path: 'https://example.test/a.png' },
    { ...image, path: image.path.replace('chat/', 'chat/../') },
  ]
  for (const file of rejected) expect(problem(send('Look', [file]))).toBe('bad_file')
  expect(problem(send('Look', Array(5).fill(notes)))).toBe('bad_file')
  expect(problem({ threadId, messages: [{ role: 'assistant', content: 'One', attachments: [notes] }, { role: 'user', content: 'Two' }] })).toBe('bad_file')
  const four = { role: 'user', content: 'Four', attachments: Array(4).fill(notes) }
  expect(problem({ threadId, messages: [four, four] })).toBeNull()
  expect(problem({ threadId, messages: [four, four, four] })).toBe('bad_file')
})

test('a cut name cannot break the row it is stored in', () => {
  const read = readConversation(send('Look', [{ ...notes, name: '\udc4d notes\u0000.md' }]))
  expect('body' in read && read.body.messages[0].attachments![0].name).toBe('  notes .md')
})

test('files come with a rule against typing someone by their looks', () => {
  const read = readConversation(send('What is this?', [image]))
  if (!('body' in read)) throw Error('Expected a valid message')
  expect(systemPrompt(planTurn(read.body), [])).toContain('never type someone from a photo')
})

const conversation = (turns: { text: string; attachments?: readonly Attachment[] }[]) => {
  const messages = turns.flatMap(({ text, attachments }, i): Message[] => [
    { id: 'q' + i, seq: i, role: 'user', text, queued: false, attachments },
    ...(i < turns.length - 1 ? [{ id: 'r' + i, seq: i, role: 'bot' as const, text: 'Answer '.repeat(1000), status: 'done' as const }] : []),
  ])
  return history({ id: threadId, title: '', pinned: false, busy: false, messages })
}

const past = (body: ReturnType<typeof history>) => body.messages.slice(0, -1).reduce((sum, { content }) => sum + tokensOf(content), 0)

test('a long chat sends its newest turns whole, within a budget', () => {
  const long = 'a'.repeat(messageMax)
  const body = conversation(Array.from({ length: 12 }, () => ({ text: long })))
  // Five turns of about 8,000 tokens fit, and the question itself goes in full.
  expect(body.messages).toHaveLength(11)
  expect(body.messages.every(({ role, content }) => content === (role === 'user' ? long : 'Answer '.repeat(1000)))).toBe(true)
  expect(past(body)).toBeLessThanOrEqual(historyBudget.sent.tokens)
  expect(body.messages[0].role).toBe('user')
  expect(problem(body)).toBeNull()
  // Many short turns, or text in another script, stay within what the server takes.
  const short = Array.from({ length: 200 }, (_, i): Message[] => [
    { id: 'q' + i, seq: i, role: 'user', text: 'Question ' + i, queued: false },
    ...(i < 199 ? [{ id: 'r' + i, seq: i, role: 'bot' as const, text: '回答'.repeat(400), status: 'done' as const }] : []),
  ]).flat()
  const many = history({ id: threadId, title: '', pinned: false, busy: false, messages: short })
  expect(problem(many)).toBeNull()
  expect(many.messages.at(-1)!.content).toBe('Question 199')
  // One oversized turn is left out rather than cut.
  const huge = history({ id: threadId, title: '', pinned: false, busy: false, messages: [
    { id: 'a', seq: 1, role: 'user', text: 'First', queued: false }, { id: 'b', seq: 2, role: 'bot', text: 'x'.repeat(historyBudget.sent.tokens * 4), status: 'done' },
    { id: 'c', seq: 3, role: 'user', text: 'Second', queued: false },
  ] })
  expect(huge.messages.map(({ content }) => content)).toEqual(['Second'])
})

test('a follow-up still has the files of earlier questions, before and after a reload', () => {
  const followUp = conversation([{ text: 'First', attachments: [{ ...image, preview: 'blob:here' }] }, { text: 'Second', attachments: [notes] }, { text: 'And this?' }])
  expect(followUp.messages.map((message) => message.attachments)).toEqual([[image], undefined, [notes], undefined, undefined])
  expect(followUp.messages[0].content).toBe('First')
  expect(problem(followUp)).toBeNull()
})

test('the newest files come first when there are too many, and the rest are named', () => {
  const file = (n: number) => stored(`${n}.png`, 'image/png')
  const many = conversation([[1, 2, 3, 4], [5, 6, 7, 8], [9]].map((set) => ({ text: 'Look', attachments: set.map(file) })))
  const sent = many.messages.map((message) => message.attachments?.map((item) => item.name))
  expect(sent.flat().filter(Boolean)).toHaveLength(maxSentFiles)
  expect(sent.at(-1)).toEqual(['9.png'])
  expect(many.messages[0].content).toBe('Look\n\n[Attached earlier and not included here: 4.png]')
  expect(problem(many)).toBeNull()
})

test('trying again sends a file once', () => {
  const again = conversation([{ text: 'Look', attachments: [image] }, { text: 'Look', attachments: [image] }])
  expect(again.messages.map((message) => message.attachments)).toEqual([undefined, undefined, [image]])
  expect(again.messages[0].content).toBe('Look')
})

test('files from before they were kept are only named', () => {
  const old = conversation([{ text: 'First', attachments: [{ name: 'chart.png', mediaType: 'image/png' }] }, { text: 'What was it?' }])
  expect(old.messages.some((message) => message.attachments)).toBe(false)
  expect(old.messages[0].content).toContain('not included here: chart.png')
  // A question that fills its limit still sends, even when there is no room to name its lost file.
  expect(problem(conversation([{ text: 'a'.repeat(messageMax), attachments: [{ name: 'x.txt', mediaType: 'text/plain' }] }]))).toBeNull()
})

test('notes are recalled for every question except one about a chart', () => {
  const plan = (entry?: { kind: 'chart'; summary: string }) => planTurn({ threadId, entry, messages: [{ role: 'user', content: 'What is fixed here?' }] })
  expect(plan().autoRecall).toBe(true)
  expect(plan({ kind: 'chart', summary: 'Oi and De' }).autoRecall).toBe(false)
})

test('the assistant is told the real limits, from the constants that enforce them', () => {
  const prompt = systemPrompt(planTurn({ threadId, messages: [{ role: 'user', content: 'How many messages do I get?' }] }, { saved: { status: 'guest' }, usage: { used: 14, limit: 20 } }), [])
  for (const fact of ['20 as a guest', '50 with a free account', '200 for an account', 'up to 25,000 characters', 'used 14 of their 20 messages today'])
    expect(prompt).toContain(fact)
})
