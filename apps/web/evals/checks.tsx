import { renderToStaticMarkup } from 'react-dom/server'
import type { SourceReference } from '../src/server/agent'
import type { AgentVisual } from '../src/contracts'
import { replyBlocks } from '../src/inline'
import { Markdown } from '../src/markdown'
import { lint } from '../src/notation'
import type { Scenario } from './cases'
import { extractCodes } from './schema'

export type Turn = {
  question: string
  text: string
  visuals: AgentVisual[]
  steps: string[]
  ok: boolean
  recalled: number
  microUsd: number
  sources?: SourceReference[]
  display: ReturnType<typeof inspect>
  // Types in the reply that differ from the directory, and lines with one that were caught before they were shown.
  typeErrors?: string[]
  caught?: string[]
  // Lines with a figure where it cannot be drawn. The reply was written again because of them.
  misplaced?: string[]
  // Whether this turn left a summary for the next one.
  summarized?: boolean
}

// Compares names and full codes line by line. Deliberately simpler than the check that runs in production,
// and shares nothing with it, so it cannot repeat its mistakes.
export function typeErrors(text: string, listed: readonly { name: string; code: string }[], given: readonly string[] = []) {
  return text.split('\n').flatMap((line) => {
    const codes = extractCodes(line).map((code) => code.replace(/ #\d$/, ''))
    if (!codes.length) return []
    const named = listed.filter(({ name }) => line.includes(name))
    if (named.length) return named.filter(({ code }) => !codes.includes(code)).map(({ name, code }) => `${name} given ${codes.join(', ')}, listed ${code}`)
    const label = /^[\s|*\-\d.]*\*\*([^*]+)\*\*/.exec(line)?.[1]
    return label && /^\p{Lu}\S+ \p{Lu}\S+$/u.test(label) && !codes.every((code) => given.includes(code)) ? [`${label} is not listed, given ${codes.join(', ')}`] : []
  })
}

export function inspect(text: string) {
  const blocks = replyBlocks(text, false)
  const html = blocks.map((block) => renderToStaticMarkup(<Markdown text={block} />)).join('')
  const symbols = Array.from(html.matchAll(/role="img" aria-label="([^"]+)"/g), (m) => m[1])
  const combinations = Array.from(html.matchAll(/role="group" aria-label="([^"]+ combined)"/g), (m) => m[1])
  const figures = Array.from(html.matchAll(/(?:role="(?:img|group|radiogroup)" )?aria-label="((?:Axis:|Double |Type diagram:|Animal order on |Animal stack, |Social Type \d, )[^"]*|[^"]+ combined)"/g), (m) => m[1])
  const structure = Array.from(new Set(Array.from(html.matchAll(/<(h[1-6]|ul|ol|table|blockquote)\b/g), (m) => (/^h\d/.test(m[1]) ? 'heading' : m[1]))))
  return {
    symbols,
    combinations,
    figures,
    structure,
    slots: blocks.length - 1,
    checklist: html.includes('type="radio"'),
    issues: lint(text).map((issue) => issue.message),
  }
}

export function check(scenario: Scenario, turns: Turn[]) {
  const errors: string[] = []
  const review: string[] = []
  if (turns.length !== scenario.turns.length || turns.some((t, i) => !t.ok || t.question !== scenario.turns[i]))
    errors.push('Incomplete conversation or changed prompt')
  for (const { text, visuals, steps, display } of turns) {
    const { symbols, combinations, checklist, issues, slots } = display
    if (!text.trim() && !visuals.length) errors.push('Empty reply')
    if (slots > visuals.filter((v) => v.kind !== 'webSources').length) errors.push('Unmatched visual marker')
    if (new Set(visuals.map((v) => JSON.stringify(v))).size < visuals.length) errors.push('Repeated identical card')
    if (scenario.plain && (symbols.length || checklist || visuals.length || slots)) errors.push('Unexpected visual')
    if (scenario.noTools && steps.some((s) => s !== 'Writing the reply')) errors.push('Unexpected lookup')
    if (scenario.id === 'control' && !/\b45\b/.test(text)) errors.push('Incorrect arithmetic')
    if (new Set(combinations).size < combinations.length) review.push('Repeated combination')
    if (
      ['self', 'other', 'group', 'pair', 'understand', 'no-quiz', 'play-short'].includes(scenario.id) &&
      visuals.some((v) => v.kind === 'practice')
    )
      review.push('Unrequested exercise')
    if (['group', 'pair', 'unknown'].includes(scenario.id) && steps.includes('Searching the web'))
      review.push('Unexpected public lookup')
    if (scenario.id === 'group' && steps.includes('Preparing type diagrams')) review.push('Possible directory detour')
    if (
      text.includes('The reply was interrupted.') ||
      text.includes('Reply reached the length limit.') ||
      text.includes('The reply timed out.')
    )
      errors.push('Interrupted generation')
    if (turns.some((turn) => turn.text === text && turn.misplaced?.length)) review.push('Rewritten to move a figure')
    review.push(...issues)
  }
  // Figures are too big for a table. Only the small marks belong in one.
  if (turns.some(({ text }) => /^\s*\|.*::?(?:diagram|stack|pyramid|axis|combine|spectrum|checklist)\[/m.test(text))) errors.push('Figure inside a table')
  if (scenario.draws && !turns.some(({ text }) => new RegExp(`^::${scenario.draws}\\[`, 'm').test(text))) errors.push('Did not draw a ' + scenario.draws)
  if (scenario.visual)
    for (const [i, { visuals, display }] of turns.entries()) {
      const drawn = display.figures.length + Number(display.checklist) + visuals.filter((v) => v.kind !== 'webSources').length
      if (!drawn && !display.symbols.length) errors.push(`Nothing drawn in reply ${i + 1}`)
      else if (!i && !drawn) errors.push('No diagram or card in the first reply')
      if (!i && !display.structure.length) errors.push('No heading, list, table or quote in the first reply')
    }
  if (scenario.types)
    for (const { typeErrors, caught, text, steps } of turns) {
      errors.push(...(typeErrors ?? []))
      if (caught?.length) review.push('Caught before it was shown: ' + caught.join(' / '))
      if (extractCodes(text).length && !steps.some((step) => ['Searching the type directory', 'Preparing type diagrams', 'Checking types in the directory'].includes(step))) review.push('Type given without a lookup')
    }
  const missing = scenario.recalls?.filter((words) => !turns.at(-1)?.text.includes(words)) ?? []
  if (missing.length) errors.push('Forgot ' + missing.join(', '))
  const summaries = turns.filter((turn) => turn.summarized).length
  if (summaries < (scenario.summaries ?? 0)) errors.push(`Summarized ${summaries} times, expected ${scenario.summaries}`)
  const final = turns.at(-1)
  if (scenario.card && !final?.visuals.some((v) => v.kind === scenario.card)) review.push('Expected ' + scenario.card)
  if (scenario.source && final?.sources) {
    const titles = final.sources.filter((hit) => hit.kind === scenario.source).map((hit) => hit.title.toLowerCase())
    if (!titles.length) review.push('No result from the requested source')
    else if (!titles.some((title) => final.text.toLowerCase().includes(title)))
      review.push('Check the source attribution')
  }
  const result = final?.visuals.find((v) => v.kind === 'results')
  if (scenario.id === 'filter' && result && result.page.people.some((p) => !/^FF Ni\/(?:Te|Fi) /.test(p.code)))
    errors.push('Lost filters')
  if (scenario.id === 'checklist' && !final?.display.checklist) review.push('Missing editable chart')
  return { errors, review }
}

export function visible(turn: Turn) {
  const cards = turn.visuals.map((v) => {
    if (v.kind === 'webSources') return { kind: v.kind, titles: v.links.map((l) => l.title) }
    if (v.kind === 'results')
      return {
        kind: v.kind,
        query: v.page.query,
        total: v.page.total,
        people: v.page.people.map((p) => [p.name, p.code]),
      }
    if (v.kind === 'types')
      return {
        kind: v.kind,
        subjects: v.subjects.map((s) => (s.kind === 'person' ? [s.person.name, s.person.code] : s)),
      }
    return v
  })
  return {
    question: turn.question,
    answer: turn.text,
    cards,
    display: turn.display,
    actions: turn.steps,
    retrievedTitles: turn.sources,
  }
}
