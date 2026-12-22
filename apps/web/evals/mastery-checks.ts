import type { DeterministicChecks } from './suite'

export type CapturedTurn = {
  question: string
  text: string
  tools: string[]
  visuals: unknown[]
  recalled: number
  sources: { title: string; kind: string }[]
  ok: boolean
  error?: string
}

export type CheckResult = { errors: string[]; notes: string[] }

const visible = (text: string) => text.replace(/<!--visual-->/g, '').trim()

export function runDeterministicChecks(checks: DeterministicChecks | undefined, turns: CapturedTurn[]): CheckResult {
  const errors: string[] = []
  const notes: string[] = []
  if (!turns.length) return { errors: ['No turns captured'], notes }
  if (turns.some((turn) => !turn.ok)) errors.push('Incomplete or failed agent turn')
  const last = turns.at(-1)!
  const prose = visible(turns.map((turn) => turn.text).join('\n\n'))
  const lastProse = visible(last.text)
  if (checks?.requireProseWithVisual && last.visuals.length && lastProse.length < (checks.minLength ?? 40))
    errors.push('Diagram turn returned empty or stub prose')
  if (checks?.minLength && lastProse.length < checks.minLength) errors.push(`Reply shorter than ${checks.minLength} characters`)
  if (!lastProse && !last.visuals.length) errors.push('Empty reply')
  if (/vertexaisearch/i.test(prose)) errors.push('Raw vertexaisearch redirect URL')
  for (const pattern of checks?.mustMatch ?? []) {
    try {
      if (!new RegExp(pattern, 'i').test(prose)) errors.push('Missing required pattern: ' + pattern)
    } catch {
      errors.push('Invalid mustMatch pattern: ' + pattern)
    }
  }
  for (const pattern of checks?.mustNotMatch ?? []) {
    try {
      if (new RegExp(pattern, 'i').test(prose)) errors.push('Forbidden pattern: ' + pattern)
    } catch {
      errors.push('Invalid mustNotMatch pattern: ' + pattern)
    }
  }
  for (const snippet of checks?.mustInclude ?? []) {
    if (!prose.toLowerCase().includes(snippet.toLowerCase())) errors.push('Missing required text: ' + snippet)
  }
  if (checks?.requireSearchKnowledgeOnLastTurn) {
    const searched = last.tools.some((step) => /Searching OPS material/i.test(step))
    if (!searched) errors.push('Pushback turn did not call searchKnowledge')
  }
  if (checks?.forbidTypeRevealVisual) {
    const revealed = turns.some((turn) =>
      turn.visuals.some((visual) => visual && typeof visual === 'object' && 'kind' in visual && (visual.kind === 'types' || visual.kind === 'results')),
    )
    if (revealed) errors.push('Spoiler-free practice opened a type or directory card')
  }
  if (!errors.length) notes.push('Deterministic checks passed')
  return { errors, notes }
}

export function validateCheckPatterns(checks: DeterministicChecks | undefined) {
  const errors: string[] = []
  for (const pattern of [...(checks?.mustMatch ?? []), ...(checks?.mustNotMatch ?? [])]) {
    try {
      new RegExp(pattern, 'i')
    } catch {
      errors.push(pattern)
    }
  }
  return errors
}
