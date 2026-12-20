import { expect, test } from 'bun:test'
import { entryContext } from './entry'
import { conversation, modelMessages } from './server/agent'
import { history } from './transport'
import { createChat } from './threads'

test('a chart travels with one thread, outside its displayed message and the 15-message limit', () => {
  const store = createChat({ schedule: () => () => {} })
  const entry = { kind: 'chart' as const, summary: 'FF Ni/Te BP/C(S)' }
  const question = 'What does this mean?'
  const count = store.getState().threads.length
  expect(store.send(' ', null, entry)).toBe(false)
  expect(store.getState().threads).toHaveLength(count)
  expect(store.send(question, null, entry)).toBe(true)
  const t = store.getState().threads[0]
  expect(t.messages[0].text).toBe(question)
  const body = history(t)
  expect(body.entry).toEqual(entry)
  const messages = Array.from({ length: 15 }, (_, i) => ({ role: i % 2 ? 'assistant' as const : 'user' as const, content: question }))
  const request = conversation.parse({ ...body, threadId: crypto.randomUUID(), messages })
  const sent = modelMessages(request.messages, request.entry)
  expect(sent).toHaveLength(15)
  expect(sent.at(-1)?.content).toContain(entry.summary)
  expect(request.messages.at(-1)?.content).toBe(question)
  store.newThread()
  store.send('Unrelated')
  expect(history(store.getState().threads[0]).entry).toBeUndefined()
})

test('the search origin preserves visible order and rejects unbounded data', () => {
  const entry = entryContext.parse({ kind: 'search', page: 2, people: ['Will Smith', 'Keanu Reeves'] })
  const question = 'Who is the second one?'
  const [sent] = modelMessages([{ role: 'user', content: question }], entry)
  expect(sent.content).toContain(JSON.stringify(entry))
  expect(sent.content.endsWith(question)).toBe(true)
  expect(entryContext.safeParse({ ...entry, people: Array(1000).fill('x') }).success).toBe(false)
  expect(entryContext.safeParse({ kind: 'chart', summary: 'x'.repeat(2501) }).success).toBe(false)
})

test('analytics keeps the displayed order and rejects inconsistent chart data', () => {
  const family = { dimension: 'family', labels: ['NT', 'NF'], counts: [12, 6], total: 18 }
  const animals = { dimension: 'firstAnimal', labels: ['Consume', 'Play'], counts: [11, 7], total: 18 }
  const types = { dimension: 'type', labels: ['FF Ni/Te BP/C(S)'], counts: [2], total: 18 }
  const entry = entryContext.parse({ kind: 'analytics', charts: [family, animals, types] })
  const [message] = modelMessages([{ role: 'user', content: 'What is the second column?' }], entry)
  expect(message.content).toContain(JSON.stringify(animals))
  for (const counts of [[1], [12, 7], [-1, 3]]) {
    expect(entryContext.safeParse({ kind: 'analytics', charts: [{ ...family, counts }, animals, types] }).success).toBe(false)
  }
})

test('a question before the overview loads preserves Analytics as the origin without counts', () => {
  const pending = entryContext.parse({ kind: 'analytics', charts: [] })
  const [message] = modelMessages([{ role: 'user', content: 'Which family is largest?' }], pending)
  expect(message.content).toContain(JSON.stringify(pending))
  expect(entryContext.safeParse({ kind: 'analytics', charts: [{ dimension: 'family', labels: ['NF'], counts: [1], total: 1 }] }).success).toBe(false)
})
