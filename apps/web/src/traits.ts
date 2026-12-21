import { normalizeCode } from './codec'
import type { ParsedType, SpectrumRow, TraitPole } from './contracts'
import { codeOf } from './ops'
import ranks from './rank'

// PA-old's TypeChart analytics, evaluated once for every canonical type. Each column
// is a rank towards the right pole (1 = strongest). The old tables include ties.
export const axes = ['energy', 'gathering', 'perception', 'judgment', 'modality'] as const
type Axis = (typeof axes)[number]
export const scales: Record<Axis, [string, string, number]> = {
  energy: ['Introversion', 'Extroversion', 512],
  gathering: ['Organize', 'Gather', 512],
  perception: ['Sensory', 'Intuition', 128],
  judgment: ['Feeling', 'Thinking', 128],
  modality: ['Feminine', 'Masculine', 512],
}
// Tool requests can name a pole directly. Keep axis names for general overviews.
export const traitChoices = [
  ...axes,
  'introversion',
  'extroversion',
  'organize',
  'gather',
  'sensory',
  'intuition',
  'feeling',
  'thinking',
  'feminine',
  'masculine',
] as const

const table: Record<string, number[]> = ranks
export type Group = { label: string; matches: readonly ParsedType[] }

// Reproduce getResults in PA-old. Rank one is displayed as 100 even when the
// ordinary formula would round down. Keep the upper endpoint in the final bin.
function percentage(rank: number, total: number) {
  return rank === 1 ? 100 : Math.round((100 - (rank / total) * 100 + Number.EPSILON) * 10) / 10
}

export function pole(values: number[], total: number): TraitPole {
  const best = Math.min(...values)
  const worst = Math.max(...values)
  const bins = new Set(values.map((r) => Math.min(15, Math.floor(percentage(r, total) / 6.25))))
  return {
    best,
    worst,
    total,
    low: percentage(worst, total),
    high: percentage(best, total),
    bins: [...bins].sort((a, b) => a - b),
  }
}

export function requestedRows(requested: readonly (typeof traitChoices)[number][], groups: readonly Group[]) {
  const rows = new Map<Axis, SpectrumRow>()
  for (const key of requested) {
    const axis = axes.find((a) => a === key || scales[a][0].toLowerCase() === key || scales[a][1].toLowerCase() === key)
    if (!axis || rows.has(axis)) continue
    rows.set(axis, traitRow(axis, groups, scales[axis][0].toLowerCase() === key))
  }
  return [...rows.values()]
}

export function traitRow(axis: Axis, groups: readonly Group[], reverse = false): SpectrumRow {
  const [a, b, count] = scales[axis]
  const [left, right] = reverse ? [b, a] : [a, b]
  const index = axes.indexOf(axis)
  const points = groups.map(({ label, matches }) => {
    const values = matches.map((t) => table[normalizeCode(codeOf(t))][index])
    const direct = pole(values, count)
    // The two ranks sum to total + 1. Inverting the displayed percentage loses a rank.
    const inverse = pole(
      values.map((rank) => count + 1 - rank),
      count,
    )
    const [leftPole, rightPole] = reverse ? [direct, inverse] : [inverse, direct]
    return { label, low: rightPole.low, high: rightPole.high, leftPole, rightPole }
  })
  return { left, right, points }
}
