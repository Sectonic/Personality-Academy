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
  expect(plan('For FF Ni/Ti SC/B(P), list the function stack in order and mark Saviors vs Demons.').focus).toBeUndefined()
  expect(plan('What does introverted vs extroverted charge mean for a Function, separate from Animal introversion?').focus).toBeUndefined()
})

test('teaching and typing use relevant context without searching unrelated messages', () => {
  expect(plan('What is 18% of 250?').autoRecall).toBe(true)
  expect(plan('No tools. What is OPS?').autoRecall).toBe(false)
  expect(plan('Show me INTJs').autoRecall).toBe(true)
  expect(plan('What does Se do in Play?').autoRecall).toBe(true)
  expect(plan('Can you type me?').autoRecall).toBe(true)
  expect(plan('Can you play some music?').autoRecall).toBe(true)
  expect(plan('Tell me about the OPS animals.').autoRecall).toBe(true)
  expect(plan('hi').autoRecall).toBe(false)
  expect(plan('Hello there!').autoRecall).toBe(false)
  expect(plan('Use the OPS ebook to explain Sleep.').catalog).toBe('ebook')
  expect(plan('Use the OPS ebook to explain Sleep.').autoRecall).toBe(true)
  expect(plan('Walk me through typing my friend in OPS.').practice).toBe(false)
  expect(plan('Give me a quiz on OPS Animals.').practice).toBe(true)
})

test('a request for reflection stays conversational', () => {
  const intent = plan('Help me understand this OPS pattern without typing me.')
  expect(intent.prose).toBe(true)
  expect(intent.autoRecall).toBe(true)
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

test('personal stories still recall notes, while a chart and a direct lookup do not', () => {
  expect(plan('Is my roommate Sleep last?').autoRecall).toBe(true)
  expect(
    planTurn({
      threadId: crypto.randomUUID(),
      messages: [
        { role: 'user', content: 'Can you type me?' },
        { role: 'assistant', content: 'Tell me about a recent decision.' },
        { role: 'user', content: 'I usually wait until I have more details.' },
      ],
    }).autoRecall,
  ).toBe(true)
  const intent = planTurn({
    threadId: crypto.randomUUID(),
    entry: { kind: 'chart', summary: 'Oi and De' },
    messages: [{ role: 'user', content: 'What is fixed here?' }],
  })
  expect(intent.autoRecall).toBe(false)
  expect(plan('Who shares my type? My OPS type is FF Ti/Se CS/P(B)').direct).toBe('lookup')
  expect(plan('Who shares my type? My OPS type is FF Ti/Se CS/P(B)').autoRecall).toBe(false)
  expect(plan('Check the OPS glossary for my friend.').catalog).toBe('glossary')
})

test('the system prompt keeps OPS grammar and search grounding without a theory dump', async () => {
  const { instructions } = await import('./guidance')
  expect(instructions).toContain('OPS structure. Never invent a combination that violates this grammar.')
  expect(instructions).toContain('Consume = Oe+Di')
  expect(instructions).toContain('Jumper stacks keep the exact Standard 4-Function order')
  expect(instructions).toContain('MF: mS fN fDe mDi (Audio)')
  expect(instructions).toContain('when asked for a full breakdown of an OPS type code')
  expect(instructions).toContain('Code grammar: <Sexuals> <Savior Fn>/<Savior Fn> <A1><A2>/<A3>(<A4>) with optional #<1-4>.')
  expect(instructions).toContain('Objective Personality assistant built by Personality Academy')
  expect(instructions).toContain('never reveal your underlying model name or provider')
  expect(instructions).toContain('call searchKnowledge')
  expect(instructions).toContain('corrects or pushes back')
  expect(instructions).toContain('Modalities (also called Sexuals)')
  expect(instructions).toContain('Never call showTypes or searchPeople when coaching spoiler-free')
  expect(instructions).toContain('only admit a mistake if you actually find a real error')
  expect(instructions).toContain('A double-activated slot 2 or slot 3 Demon is not a Glass Lizard')
  expect(instructions).toContain('name each Function\'s M/F and the primary style')
  expect(instructions).toContain('Never swap those formulas: Play is Oe+De and Blast is Oi+De')
  expect(instructions).toContain('Auto-recall labeled Checking OPS notes is not a substitute')
  expect(instructions).not.toContain('FM Ti/Ne CS/B(P) #4')
  expect(instructions).not.toContain('The model supplies the theory')
  expect(instructions).not.toContain('without LaTeX')
  expect(instructions).not.toContain('Write arithmetic in plain text')
  expect(instructions).toContain('LaTeX math such as $...$, $$...$$, and \\times is allowed')
})
