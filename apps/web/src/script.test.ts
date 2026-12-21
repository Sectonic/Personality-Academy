import { expect, test } from 'bun:test'
import { CASE, STARTERS, answer } from './script'

const kinds = (qs: readonly string[]) => qs.map((q) => answer(q).visual?.kind)

test('each of the four starters gets its own answer and its own visual', () => {
  expect(STARTERS.map((s) => s.id)).toEqual(['learn', 'me', 'people', 'compare'])
  expect(kinds(STARTERS.map((s) => s.prompt))).toEqual(['type', 'case', 'people', 'compare'])
  expect(new Set(STARTERS.map((s) => answer(s.prompt).text)).size).toBe(4)
  expect(answer('Teach me personality theory from scratch.').text).toContain('Saviors')
  expect(answer('Help me figure out my type.').text).toContain('nobody is asking')
})

test('the landing questions and the follow-ups under a type card still have answers', () => {
  expect(kinds(['Show me MF Ti/Ne CP/S(B) #3.', 'Where does CP/S(B) sit between introverted and extroverted?', 'Who has been typed?', 'Compare Kristen Stewart and Will Smith.', 'Walk me through typing someone.', 'Compare two types', 'What is a Savior function?', 'Explain the four Animals'])).toEqual(['type', 'spectrum', 'people', 'compare', 'case', 'compare', 'type', 'stack'])
})

test('answers about people state only what is on record', () => {
  expect(answer('Show me Keanu Reeves')).toEqual({ text: 'Keanu Reeves is typed FF Ti/Se CS/P(B), Social Type #4.', visual: { kind: 'type', of: 'keanu-reeves' } })
  expect(answer('compare gosling with reeves')).toMatchObject({ visual: { kind: 'compare', a: 'ryan-gosling', b: 'keanu-reeves' } })
  expect(answer('Compare two people.').text).toStartWith('Will Smith is typed MF Fe/Se PB/C(S), Social Type #2. Kristen Stewart is typed FM Te/Se PC/S(B), Social Type #3.')
  expect(answer('What types are famous people?').text).toBe('Four so far, each from a Personality Academy class typing: Ryan Gosling, Will Smith, Kristen Stewart, Keanu Reeves. Open one for their full type, or ask to compare two.')
})

test('the typing case asks about clues it has, and every answer is among its options', () => {
  expect(CASE.clues.map((c) => c.prompted)).toEqual([false, true, false])
  for (const step of CASE.steps) {
    expect(CASE.clues[step.clue]).toBeDefined()
    expect(step.options as readonly string[]).toContain(step.answer)
    expect(step.why.length).toBeGreaterThan(20)
  }
  expect(CASE.steps.map((s) => s.answer)).toEqual(['Gathering something new', 'For themselves', 'Less. They were asked', 'Consume'])
})

test('anything else gets the fallback, with no visual', () => {
  expect(answer('what is the weather')).toEqual({ text: expect.stringContaining('sample answers') })
})
