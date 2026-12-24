import { expect, test } from 'bun:test'
import { isSummaryMessage } from 'ai'
import { historyBudget, tokensOf } from '../limits'
import { botRow } from './chats'
import { dueForSummary, merge, sinceSummary, summaryText } from './compaction'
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
  const next = sinceSummary(chat(19, 100), { facts: [], recap: 'Earlier', from })
  expect(next[0]).toMatchObject({ role: 'user', run: from })
  expect(next.length).toBeLessThan(first.length)
  expect(dueForSummary(next, now)).toBeUndefined()
  // After a reload the page may only have turns newer than the summary.
  const loaded = chat(19, 100).slice(-9)
  expect(sinceSummary(loaded, { facts: [], recap: 'Earlier', from: id(1) })).toEqual(loaded)
  expect(sinceSummary(loaded)).toEqual(loaded)
})

test('turns the page no longer sends are summarized too, however few there are', () => {
  const unsent = chat(3, 100).slice(0, -1)
  const messages = chat(4, 100)
  const due = dueForSummary(messages, now, unsent)!
  expect(due).toEqual({ older: unsent, from: id(0) })
  // An old chat can have more of them than the page ever loads.
  const old = chat(60, 100).slice(0, -1)
  const reopened = dueForSummary(messages, now, old)!
  expect(reopened.older.slice(0, old.length)).toEqual(old)
  expect(reopened.older.at(-1)!.role).toBe('assistant')
})

test('the model reads the summary first, marked as no source for a type', () => {
  const [summary, question] = modelMessages(chat(0, 0), undefined, undefined, 'They compared Ellen and Wanda.')
  expect(isSummaryMessage(summary)).toBe(true)
  expect(summary).toMatchObject({ role: 'user', content: expect.stringMatching(/not a source for anyone’s OPS type code[^]*searchPeople[^]*They compared Ellen and Wanda\.$/) })
  expect(question).toEqual({ role: 'user', content: 'The question now' })
  expect(modelMessages(chat(0, 0))).toHaveLength(1)
})

test('a summary never leaves the server with the reply that made it', () => {
  const row = { id: '1', run: now, question: 'Hi', answer: 'Hello', visual: null, status: 'done' as const, details: { steps: ['Writing the reply'], compaction: { facts: [{ text: 'Private', about: 'person' as const }], recap: 'Private', from: now } } }
  expect(botRow(row)).toMatchObject({ text: 'Hello', steps: ['Writing the reply'] })
  expect(JSON.stringify(botRow(row))).not.toContain('Private')
})

const person = (text: string) => ({ text, about: 'person' as const })
const detail = (text: string) => ({ text, about: 'detail' as const })

test('a later summary cannot lose what an earlier one kept', () => {
  const first = merge(undefined, { facts: [person('Jo has a sister, Mara Quinn.'), person('Tobias says he is FF Ni/Te BP/C(S).'), detail('Read a green book.')], outdated: [], recap: 'Talked about Oi.' })
  // One that only noticed the newest turns, as happened in a live run.
  const second = merge(first, { facts: [detail('Went to Porto.')], outdated: [], recap: 'Talked about Porto.' })
  expect(second.facts.map(({ text }) => text)).toEqual(['Jo has a sister, Mara Quinn.', 'Tobias says he is FF Ni/Te BP/C(S).', 'Read a green book.', 'Went to Porto.'])
  expect(second.recap).toBe('Talked about Porto.')
  // A correction replaces the fact it names, and an update that wipes the list is not believed.
  const third = merge(second, { facts: [person('Tobias now says he is FM Se/Fi CP/S(B).')], outdated: [2], recap: '' })
  expect(summaryText(third)).not.toContain('FF Ni/Te')
  expect(third.recap).toBe('Talked about Porto.')
  expect(merge(third, { facts: [], outdated: [1, 2, 3, 4], recap: 'x' }).facts).toEqual(third.facts)
  expect(merge(third, { facts: [third.facts[0]], outdated: [], recap: 'x' }).facts).toEqual(third.facts)
})

test('old details make room for new ones before anything about a person does', () => {
  let kept = merge(undefined, { facts: [person('Mara is a sister.')], outdated: [], recap: '' })
  for (let i = 0; i < 100; i++) kept = merge(kept, { facts: [detail('Event ' + i)], outdated: [], recap: 'x' })
  expect(kept.facts).toHaveLength(61)
  expect(kept.facts[0].text).toBe('Mara is a sister.')
  expect(kept.facts.at(-1)!.text).toBe('Event 99')
})
