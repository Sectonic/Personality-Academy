import { expect, test } from 'bun:test'
import { isSummaryMessage } from 'ai'
import { historyBudget, tokensOf } from '../limits'
import { botRow } from './chats'
import { dueForSummary, sinceSummary } from './compaction'
import { modelMessages, type Conversation } from './turn'

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const now = id(999)
// `size` is about how many tokens each reply takes. Every reply ends with a card.
const chat = (turns: number, size: number, named = true): Conversation['messages'] => [
  ...Array.from({ length: turns }, (_, i): Conversation['messages'] => [
    { role: 'user', content: 'Question ' + i, ...(named && { run: id(i) }) },
    { role: 'assistant', content: 'a'.repeat(size * 4) + '\nDisplayed: {"card":' + i + '}' },
  ]).flat(),
  { role: 'user', content: 'The question now' },
]
const size = (messages: Conversation['messages']) => messages.reduce((sum, { content }) => sum + tokensOf(content), 0)

test('nothing is summarized until the chat passes its budget', () => {
  expect(dueForSummary(chat(0, 0), now)).toBeUndefined()
  expect(dueForSummary(chat(historyBudget.compact.turns - 1, 100), now)).toBeUndefined()
  expect(dueForSummary(chat(5, 4000), now)).toBeUndefined()
})

test('past the budget, whole turns are summarized and the recent ones are kept as written', () => {
  for (const [turns, each] of [[historyBudget.compact.turns, 100], [7, 4000], [12, 2500]]) {
    const messages = chat(turns, each)
    const due = dueForSummary(messages, now)!
    const kept = messages.slice(due.older.length)
    // A question, its reply and its cards are never parted.
    expect(due.older.at(-1)!.role).toBe('assistant')
    expect(kept[0]).toMatchObject({ role: 'user', run: due.from })
    expect(kept.at(-1)!.content).toBe('The question now')
    expect(size(kept)).toBeLessThanOrEqual(historyBudget.recent.tokens)
    expect(kept.filter(({ role }) => role === 'user').length).toBeLessThanOrEqual(historyBudget.recent.turns)
    expect(kept.length).toBeGreaterThan(1)
  }
})

test('a last turn too big for the recent window is summarized, and the question stays', () => {
  const messages = chat(2, 13_000)
  const due = dueForSummary(messages, now)!
  expect(due).toEqual({ older: messages.slice(0, -1), from: now })
})

test('turns from before runs were kept are all summarized, since nothing marks where they start', () => {
  const messages = chat(20, 100, false)
  expect(dueForSummary(messages, now)).toEqual({ older: messages.slice(0, -1), from: now })
})

test('the next turn picks up where the summary ends, and the one after folds it in', () => {
  const first = chat(18, 100)
  const { from } = dueForSummary(first, now)!
  const next = sinceSummary(chat(19, 100), { summary: 'Earlier', from })
  expect(next[0]).toMatchObject({ role: 'user', run: from })
  expect(next.length).toBeLessThan(first.length)
  expect(dueForSummary(next, now)).toBeUndefined()
  // After a reload the page may only have turns newer than the summary.
  const loaded = chat(19, 100).slice(-9)
  expect(sinceSummary(loaded, { summary: 'Earlier', from: id(1) })).toEqual(loaded)
  expect(sinceSummary(loaded)).toEqual(loaded)
})

test('the model reads the summary first, marked as no source for a type', () => {
  const [summary, question] = modelMessages(chat(0, 0), undefined, undefined, 'They compared Ellen and Wanda.')
  expect(isSummaryMessage(summary)).toBe(true)
  expect(summary).toMatchObject({ role: 'user', content: expect.stringMatching(/not a source for anyone’s OPS type code[^]*searchPeople[^]*They compared Ellen and Wanda\.$/) })
  expect(question).toEqual({ role: 'user', content: 'The question now' })
  expect(modelMessages(chat(0, 0))).toHaveLength(1)
})

test('a summary never leaves the server with the reply that made it', () => {
  const row = { id: '1', run: now, question: 'Hi', answer: 'Hello', visual: null, status: 'done' as const, details: { steps: ['Writing the reply'], compaction: { summary: 'Private', from: now } } }
  expect(botRow(row)).toMatchObject({ text: 'Hello', steps: ['Writing the reply'] })
  expect(JSON.stringify(botRow(row))).not.toContain('Private')
})
