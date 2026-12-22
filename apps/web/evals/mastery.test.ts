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
