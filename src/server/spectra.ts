import { allTypes, normalizeCode, parseType } from '../codec'
import { ANIMALS, ORDERS, codeOf, orderCode } from '../ops'
import type { ParsedType, SpectrumRow, Subject, TraitPole } from '../contracts'
import { previewPeople } from './people'
import ranks from './rank'

// PA-old's TypeChart analytics, evaluated once for every canonical type. Each column
// is a rank towards the right pole (1 = strongest). The old tables include ties.
export const axes = ['energy', 'gathering', 'perception', 'judgment', 'modality'] as const
type Axis = (typeof axes)[number]
const scales: Record<Axis, [string, string, number]> = {
  energy: ['Introversion', 'Extroversion', 512],
  gathering: ['Organize', 'Gather', 512],
  perception: ['Sensory', 'Intuition', 128],
  judgment: ['Feeling', 'Thinking', 128],
  modality: ['Feminine', 'Masculine', 512],
}
// Tool requests can name a pole directly. Keep axis names for general overviews.
export const traitChoices = [...axes, 'introversion', 'extroversion', 'organize', 'gather', 'sensory', 'intuition', 'feeling', 'thinking', 'feminine', 'masculine'] as const

const types = [...allTypes().values()]
const table: Record<string, number[]> = ranks

export async function resolveSubject(input: string): Promise<Subject | null> {
  const type = parseType(input)
  if (type) return { kind: 'type', type }
  const order = ORDERS.find((o) => o === normalizeCode(input))
  if (order) return { kind: 'animals', order }
  const { people, total } = await previewPeople({ name: input.trim() })
  const person = people[0]
  if (!person || (total !== 1 && person.name.toLowerCase() !== input.toLowerCase())) return null
  return { kind: 'person', person }
}

type Group = { label: string; matches: ParsedType[] }
function partialGroup(input: string): Group | null | undefined {
  const code = normalizeCode(input)
  const animal = Object.entries(ANIMALS).find(([letter, a]) => letter === code || a.name.toUpperCase() === code)
  if (animal) return { label: animal[1].name + ' first', matches: types.filter((t) => t.order[0] === animal[0]) }
  // Partial codes describe the entire set of legal completions. No default modality or
  // Animal order is silently inserted to produce a single point.
  const parts = /^([MF]{2})?((?:[NSFT][EI]){0,2})([PCBS]{0,4})$/.exec(code)
  if (parts && code && !parseType(input)) {
    const [, mod, functions, order] = parts
    const matches = types.filter((t) =>
      (!mod || t.mod === mod) &&
      t.saviors.join('').toUpperCase().startsWith(functions) &&
      t.order.startsWith(order),
    )
    const stack = ORDERS.find((o) => o === code)
    return matches.length ? { label: stack ? orderCode(stack) : input, matches } : null
  }
  // Unrecognized syntax can still be a name or full code.
  return undefined
}

export async function spectrumGroup(input: string): Promise<Group | null> {
  const partial = partialGroup(input)
  if (partial !== undefined) return partial
  const subject = await resolveSubject(input)
  if (!subject) return null
  if (subject.kind === 'animals') return null // Complete orders were handled by partialGroup.
  if (subject.kind === 'person') return subject.person.type ? { label: subject.person.name, matches: [subject.person.type] } : null
  return { label: codeOf(subject.type), matches: [subject.type] }
}

// Reproduce getResults in PA-old. Rank one is displayed as 100 even when the
// ordinary formula would round down. Keep the upper endpoint in the final bin.
function percentage(rank: number, total: number) {
  return rank === 1 ? 100 : Math.round((100 - (rank / total) * 100 + Number.EPSILON) * 10) / 10
}

function pole(values: number[], total: number): TraitPole {
  const best = Math.min(...values)
  const worst = Math.max(...values)
  const bins = new Set(values.map((r) => Math.min(15, Math.floor(percentage(r, total) / 6.25))))
  return { best, worst, total, low: percentage(worst, total), high: percentage(best, total), bins: [...bins].sort((a, b) => a - b) }
}

export function requestedRows(requested: (typeof traitChoices)[number][], groups: Group[]) {
  const rows = new Map<Axis, SpectrumRow>()
  for (const key of requested) {
    const axis = axes.find((a) => a === key || scales[a][0].toLowerCase() === key || scales[a][1].toLowerCase() === key)
    if (!axis || rows.has(axis)) continue
    rows.set(axis, traitRow(axis, groups, scales[axis][0].toLowerCase() === key))
  }
  return [...rows.values()]
}

export function traitRow(axis: Axis, groups: Group[], reverse = false): SpectrumRow {
  const [a, b, count] = scales[axis]
  const [left, right] = reverse ? [b, a] : [a, b]
  const index = axes.indexOf(axis)
  const points = groups.map(({ label, matches }) => {
    const values = matches.map((t) => table[normalizeCode(codeOf(t))][index])
    const direct = pole(values, count)
    // The two ranks sum to total + 1. Inverting the displayed percentage loses a rank.
    const inverse = pole(values.map((rank) => count + 1 - rank), count)
    const [leftPole, rightPole] = reverse ? [direct, inverse] : [inverse, direct]
    return { label, low: rightPole.low, high: rightPole.high, leftPole, rightPole }
  })
  return { left, right, points }
}

// Saved replies used 0–100 coordinates scaled by (total - 1). Recover exact ranks
// without looking up people again. Partial codes need the legal gaps restored.
export function restoreSpectrum(row: SpectrumRow): SpectrumRow {
  const axis = axes.find((key) => scales[key][1] === row.right)
  if (!axis || row.points.every((p) => p.rightPole && p.leftPole)) return row
  const total = scales[axis][2]
  const points = row.points.map((p) => {
    if (p.leftPole && p.rightPole) return p
    if (p.low !== p.high) {
      const group = partialGroup(p.label.replace(/ first$/, ''))
      if (!group) return p
      return traitRow(axis, [group]).points[0]
    }
    const rank = total - Math.round((p.low / 100) * (total - 1))
    const rightPole = pole([rank], total)
    return { label: p.label, low: rightPole.low, high: rightPole.high, rightPole, leftPole: pole([total + 1 - rank], total) }
  })
  return { ...row, points }
}
