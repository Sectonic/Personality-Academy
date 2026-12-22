import { test, expect } from 'bun:test'
import { planTurn } from './turn'

const plan = (content: string) => planTurn({ threadId: crypto.randomUUID(), messages: [{ role: 'user', content }] })

test('only force a comparison for directory subjects, not personal observations', () => {
  expect(
    plan('Compare the OPS patterns of these three people: Jo plans, Sam improvises, Lee waits.').focus,
  ).toBeUndefined()
  expect(plan('Compare OPS saviors and demons.').focus).toBeUndefined()
  expect(plan('Compare Taylor Swift and Barack Obama side by side in OPS.').focus).toBe('showTypes')
  expect(plan('What’s the official OPS type of Jo Smith?').focus).toBe('showTypes')
})

test('teaching and typing use relevant context without searching unrelated messages', () => {
  expect(plan('What is 18% of 250?').autoRecall).toBe(false)
  expect(plan('No tools. What is OPS?').autoRecall).toBe(false)
  expect(plan('Show me INTJs').autoRecall).toBe(false)
  expect(plan('What does Se do in Play?').autoRecall).toBe(true)
  expect(plan('Can you type me?').autoRecall).toBe(false)
  expect(plan('Can you play some music?').autoRecall).toBe(false)
  expect(plan('Tell me about the OPS animals.').autoRecall).toBe(true)
  expect(plan('Use the OPS ebook to explain Sleep.').catalog).toBe('ebook')
  expect(plan('Walk me through typing my friend in OPS.').practice).toBe(false)
  expect(plan('Give me a quiz on OPS Animals.').practice).toBe(true)
})

test('a request for reflection stays conversational', () => {
  const intent = plan('Help me understand this OPS pattern without typing me.')
  expect(intent.prose).toBe(true)
  expect(intent.autoRecall).toBe(false)
  expect(intent.practice).toBe(false)
})

test('a partial function pair can request a spectrum but not a full diagram', () => {
  expect(plan('Show the spectrum for all Ni/Te types on the gathering axis.').focus).toBe('spectrum')
  expect(plan('Compare Ni/Te and Si/Fe').focus).toBeUndefined()
  expect(plan('Show me the optical spectrum.').focus).toBeUndefined()
})

test('typing practice does not force a directory type card, while direct lookups still do', () => {
  for (const request of [
    'I want to learn how to type Kanye West',
    'Help me type Kanye West',
    'I want to practice typing',
    'quiz me on typing',
    'Show me how to type celebrities in OPS',
  ]) {
    const intent = plan(request)
    expect(intent.focus).not.toBe('showTypes')
    expect(intent.focus).not.toBe('searchPeople')
  }
  expect(plan("What is Kanye West's official OPS type?").focus).toBe('showTypes')
  expect(plan('What’s the official OPS type of Jo Smith?').focus).toBe('showTypes')
  expect(plan('Show me Kanye West').focus).toBeUndefined()
  expect(plan('Kanye West OPS type').focus).toBeUndefined()
})

test('a chart and a story about someone else do not trigger automatic retrieval', () => {
  expect(plan('Is my roommate Sleep last?').autoRecall).toBe(false)
  const intent = planTurn({
    threadId: crypto.randomUUID(),
    entry: { kind: 'chart', summary: 'Oi and De' },
    messages: [{ role: 'user', content: 'What is fixed here?' }],
  })
  expect(intent.autoRecall).toBe(false)
  expect(plan('Check the OPS glossary for my friend.').catalog).toBe('glossary')
})
