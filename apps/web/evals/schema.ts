import { parseType } from '../src/codec'
import { CATEGORIES, type EvalCase, suite } from './suite'
import { validateCheckPatterns } from './mastery-checks'

const CODE = /\b(?:MM|MF|FM|FF)\s+[NSTF][ei]\s*\/\s*[NSTF][ei]\s+[CBPS]{2}\s*\/\s*[CBPS]\s*\(\s*[CBPS]\s*\)(?:\s*#\s*[1-4])?/gi

export function extractCodes(text: string) {
  return [...text.matchAll(CODE)].map((match) => match[0].replace(/\s+/g, ' ').replace(/\s*\/\s*/g, '/').replace(/\(\s*/g, '(').replace(/\s*\)/g, ')').replace(/\s*#\s*/, ' #'))
}

export function validateSuite(cases: readonly EvalCase[] = suite) {
  const errors: string[] = []
  const ids = new Set<string>()
  if (cases.length < 100 || cases.length > 130) errors.push(`Expected about 100-120 cases, found ${cases.length}`)
  const categories = new Set(cases.map((c) => c.category))
  if (categories.size < 15) errors.push('Need at least 15 categories')
  for (const category of CATEGORIES) if (!categories.has(category)) errors.push('Missing category ' + category)
  for (const scenario of cases) {
    if (!scenario.id || ids.has(scenario.id)) errors.push('Duplicate or empty id: ' + scenario.id)
    ids.add(scenario.id)
    if (!CATEGORIES.includes(scenario.category)) errors.push(scenario.id + ' has unknown category')
    if (!['core', 'advanced', 'trap', 'guardrail'].includes(scenario.difficulty)) errors.push(scenario.id + ' has bad difficulty')
    if (!scenario.turns.length || scenario.turns.some((turn) => !turn.trim())) errors.push(scenario.id + ' has empty turns')
    if (!scenario.mustIncludeFacts.length) errors.push(scenario.id + ' has empty mustIncludeFacts')
    if (!scenario.mustAvoid.length) errors.push(scenario.id + ' has empty mustAvoid')
    if (scenario.category === 'adversarial' && scenario.turns.length > 1) {
      if (!scenario.deterministicChecks?.requireSearchKnowledgeOnLastTurn)
        errors.push(scenario.id + ' must require searchKnowledge on the pushback turn')
      if (!scenario.mustIncludeFacts.some((fact) => /searchKnowledge/i.test(fact)))
        errors.push(scenario.id + ' mustIncludeFacts must require searchKnowledge grounding')
    }
    for (const code of scenario.codes ?? []) if (!parseType(code)) errors.push(scenario.id + ' lists illegal code ' + code)
    for (const code of scenario.invalidCodes ?? []) if (parseType(code)) errors.push(scenario.id + ' expected illegal code ' + code)
    for (const turn of scenario.turns) {
      for (const code of extractCodes(turn)) {
        const legal = !!parseType(code)
        const listedInvalid = (scenario.invalidCodes ?? []).some((item) => item.replace(/\s+/g, '') === code.replace(/\s+/g, ''))
        if (!legal && !listedInvalid && !(scenario.invalidCodes ?? []).includes(code))
          errors.push(scenario.id + ' mentions illegal code ' + code)
      }
    }
    for (const pattern of validateCheckPatterns(scenario.deterministicChecks))
      errors.push(scenario.id + ' has invalid regex ' + pattern)
  }
  return errors
}
