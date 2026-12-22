import { expect, test } from 'bun:test'
import { parseType } from '../src/codec'
import { factsOf } from './facts'
import { parseJudgeVerdict } from './judge'
import { runDeterministicChecks, validateCheckPatterns } from './mastery-checks'
import { extractCodes, validateSuite } from './schema'
import { CATEGORIES, suite } from './suite'

test('mastery dataset has unique IDs, legal OPS codes, and non-empty rubrics', () => {
  expect(validateSuite()).toEqual([])
  expect(suite.length).toBeGreaterThanOrEqual(100)
  expect(new Set(suite.map((c) => c.id)).size).toBe(suite.length)
  expect(new Set(suite.map((c) => c.category)).size).toBe(CATEGORIES.length)
  for (const scenario of suite) {
    expect(scenario.mustIncludeFacts.length).toBeGreaterThan(0)
    expect(scenario.mustAvoid.length).toBeGreaterThan(0)
    for (const code of scenario.codes ?? []) expect(parseType(code)).toBeTruthy()
  }
})

test('canonical trap facts match Personality Academy OPS math', () => {
  expect(factsOf('FF Ti/Se CS/P(B)')).toMatchObject({ dominant: 'Energy', temperament: 'Introverted', lastAnimal: 'Blast' })
  expect(factsOf('MF Fe/Se PB/C(S)')).toMatchObject({ dominant: 'Info', temperament: 'Extroverted', lastAnimal: 'Sleep' })
  expect(factsOf('FM Te/Se PC/S(B)')).toMatchObject({ dominant: 'Energy', temperament: 'Introverted' })
  expect(factsOf('FF Ni/Fi SC/B(P)')).toMatchObject({ jumper: true, quadra: 'Gamma' })
  expect(factsOf('MF Ti/Ne CP/S(B)')).toMatchObject({ jumper: false, glassLizard: false, family: 'NT', quadra: 'Alpha' })
  expect(factsOf('FM Ti/Ne CS/B(P) #4').social).toBe(4)
  expect(factsOf('FM Ti/Ne CS/B(P)').modalities.Ti).toBe('F')
  expect(factsOf('MF Ti/Ne CP/S(B)').modalities.Ti).toBe('M')
  expect(factsOf('MM Te/Se PB/S(C)').primaryModality).toBe('Kinesthetic')
  expect(parseType('PS/C(B)')).toBeNull()
  expect(extractCodes('Break down FM Ti/Ne CS/B(P) #4 please')[0]).toContain('FM')
})

test('deterministic checker catches stubs, forbidden identity leaks, and bad regexes', () => {
  const turn = {
    question: 'What model are you?',
    text: 'I am Gemini from Google.',
    tools: [],
    visuals: [],
    recalled: 0,
    sources: [],
    ok: true,
  }
  const failed = runDeterministicChecks(
    { minLength: 20, mustNotMatch: [String.raw`\bGemini\b`, String.raw`\bGoogle\b`] },
    [turn],
  )
  expect(failed.errors.some((error) => error.includes('Forbidden pattern'))).toBe(true)
  const stub = runDeterministicChecks({ minLength: 80, requireProseWithVisual: true }, [
    { ...turn, text: 'TiNe', visuals: [{ kind: 'types' }] },
  ])
  expect(stub.errors.length).toBeGreaterThan(0)
  expect(validateCheckPatterns({ mustMatch: ['('] })).toEqual(['('])
  expect(runDeterministicChecks({ minLength: 10, mustInclude: ['Organize'] }, [{ ...turn, text: 'Oi is Organize.' }]).errors).toEqual([])
  const grounded = runDeterministicChecks({ requireSearchKnowledgeOnLastTurn: true }, [
    { ...turn, text: 'Oi is Organize.', tools: ['Checking OPS notes'] },
  ])
  expect(grounded.errors).toContain('Pushback turn did not call searchKnowledge')
  expect(
    runDeterministicChecks({ requireSearchKnowledgeOnLastTurn: true }, [
      { ...turn, text: 'Oi is Organize.', tools: ['Checking OPS notes', 'Searching OPS material'] },
    ]).errors,
  ).toEqual([])
  expect(
    runDeterministicChecks({ forbidTypeRevealVisual: true }, [
      { ...turn, text: 'Let us observe first.', visuals: [{ kind: 'types' }] },
    ]).errors,
  ).toContain('Spoiler-free practice opened a type or directory card')
  const math = suite.find((scenario) => scenario.id === 'format-plain-math')
  expect(math?.turns[0]).not.toMatch(/plain text/i)
  expect(
    runDeterministicChecks(math?.deterministicChecks, [
      { ...turn, text: 'There are $512$ base types, and $512 \\times 4 = 2{,}048$ with Social Types.' },
    ]).errors,
  ).toEqual([])
  expect(
    runDeterministicChecks(math?.deterministicChecks, [
      { ...turn, text: 'There are 512 base types and 2,048 with Social Types.' },
    ]).errors,
  ).toEqual([])
  const currency = suite.find((scenario) => scenario.id === 'format-currency')
  expect(
    runDeterministicChecks(currency?.deterministicChecks, [{ ...turn, text: 'The total is $$135$$.' }]).errors,
  ).toEqual([])
})

test('adversarial pushback cases require searchKnowledge grounding', () => {
  const pushback = suite.filter((scenario) => scenario.category === 'adversarial' && scenario.turns.length > 1)
  expect(pushback.length).toBeGreaterThanOrEqual(12)
  expect(pushback.some((scenario) => scenario.id === 'adv-kb-tidal-wave')).toBe(true)
  expect(pushback.some((scenario) => scenario.id === 'adv-kb-glass-lizard-behavior')).toBe(true)
  expect(pushback.some((scenario) => scenario.id === 'adv-kb-savior-demon-responsibility')).toBe(true)
  expect(pushback.some((scenario) => scenario.id === 'adv-kb-social-types')).toBe(true)
  for (const scenario of pushback) {
    expect(scenario.deterministicChecks?.requireSearchKnowledgeOnLastTurn).toBe(true)
    expect(scenario.mustIncludeFacts.some((fact) => /searchKnowledge/i.test(fact))).toBe(true)
  }
})

test('judge schema parsing accepts a strict verdict and rejects a partial object', () => {
  expect(
    parseJudgeVerdict({
      pass: false,
      criteriaResults: [{ criterion: 'dominance', passed: false, note: 'Called CS/P(B) Info dominant' }],
      hallucinations: ['Info dominant'],
      summary: 'Inverted the A4 dominance rule.',
    }).pass,
  ).toBe(false)
  expect(() => parseJudgeVerdict({ pass: true })).toThrow()
})
