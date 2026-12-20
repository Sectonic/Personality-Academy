import { allTypes, normalizeCode } from './codec'
import { ANIMALS, LETTERS, chartOf, codeOf, modalityOf } from './ops'
import type { Animal, Letter } from './ops'
import type { ParsedType, SpectrumRow, TraitPole } from './contracts'
import ranks from './server/rank'

// The ten OPS coins. Nine are free and one Animal coin always follows from the Saviors, which is
// why they describe 512 types and not 1024. Nothing here encodes that rule: every count, implied
// coin and impossible option is read off the table of the 512 legal types.
type CoinDef = { id: string; group: string; label: string; name: string; options: readonly [string, string]; read: (t: ParsedType) => string }

const observes = (fn: string) => fn[0] === 'N' || fn[0] === 'S'
const observerOf = (t: ParsedType) => t.saviors.find(observes)!
const deciderOf = (t: ParsedType) => t.saviors.find((fn) => !observes(fn))!
const earlier = (t: ParsedType, a: Animal, b: Animal) => ANIMALS[t.order.indexOf(a) < t.order.indexOf(b) ? a : b].name
const gender = (m: string) => (m === 'M' ? 'Masculine' : 'Feminine')

export const COINS = [
  { id: 'lead', group: 'Needs', label: 'Lead', name: 'Lead', options: ['Observer', 'Decider'], read: (t) => (observes(t.saviors[0]) ? 'Observer' : 'Decider') },
  { id: 'observing', group: 'Needs', label: 'Observer', name: 'Observer need', options: ['Oi', 'Oe'], read: (t) => 'O' + observerOf(t)[1] },
  { id: 'deciding', group: 'Needs', label: 'Decider', name: 'Decider need', options: ['Di', 'De'], read: (t) => 'D' + deciderOf(t)[1] },
  { id: 'perception', group: 'Letters', label: 'Observer', name: 'Observer letter', options: ['Sensory', 'Intuition'], read: (t) => LETTERS[observerOf(t)[0] as Letter] },
  { id: 'judgment', group: 'Letters', label: 'Decider', name: 'Decider letter', options: ['Thinking', 'Feeling'], read: (t) => LETTERS[deciderOf(t)[0] as Letter] },
  { id: 'info', group: 'Animals', label: 'Info', name: 'Info Animal', options: ['Consume', 'Blast'], read: (t) => earlier(t, 'C', 'B') },
  { id: 'energy', group: 'Animals', label: 'Energy', name: 'Energy Animal', options: ['Sleep', 'Play'], read: (t) => earlier(t, 'S', 'P') },
  // Info dominant keeps both info Animals in the first three, so an energy Animal is last.
  { id: 'dominant', group: 'Animals', label: 'Dominant', name: 'Dominant Animals', options: ['Info', 'Energy'], read: (t) => (ANIMALS[t.order[3] as Animal].kind === 'Energy' ? 'Info' : 'Energy') },
  { id: 'sensory', group: 'Modality', label: 'Sensory', name: 'Sensory modality', options: ['Masculine', 'Feminine'], read: (t) => gender(t.mod[0]) },
  { id: 'de', group: 'Modality', label: 'De', name: 'De modality', options: ['Masculine', 'Feminine'], read: (t) => gender(t.mod[1]) },
] as const satisfies readonly CoinDef[]

export type Coin = (typeof COINS)[number]
export type CoinId = Coin['id']
// The coins someone has flipped. A coin they have not flipped has no key.
export type Selection = Partial<Record<CoinId, string>>

export const TYPES: readonly ParsedType[] = [...allTypes().values()]
const READS = new Map(TYPES.map((t) => [t, Object.fromEntries(COINS.map((c) => [c.id, c.read(t)])) as Record<CoinId, string>]))

export function matchesOf(selection: Selection) {
  const choices = Object.entries(selection).filter(([, value]) => value !== undefined)
  return TYPES.filter(t => {
    const values = READS.get(t)!
    return choices.every(([id, value]) => values[id as CoinId] === value)
  })
}

const agreed = <T>(values: readonly T[]) => (values.every((v) => v === values[0]) ? values[0] : undefined)
// A coin's value when every remaining type has the same one, whether or not it was flipped.
export const settled = (matches: readonly ParsedType[], coin: Coin) => agreed(matches.map((t) => READS.get(t)![coin.id]))

// What is known about the drawing when only some types remain: each of the four coins on the ring,
// each Animal arc between them, and each row of the stack. A part is known only when every
// remaining type agrees on it. `code` is the type code with `?` wherever they do not.
export function shapeOf(matches: readonly ParsedType[]) {
  const charts = matches.map(chartOf)
  const each = <T>(read: (t: ParsedType, chart: (typeof charts)[number]) => T) => agreed(matches.map((t, k) => read(t, charts[k])))
  const corners = [0, 1, 2, 3].map((i) => {
    const letter = each((_, c) => c.corners[i][0] as Letter)
    const kind = each((_, c) => (observes(c.corners[i]) ? 'O' : 'D'))
    const attitude = each((_, c) => c.corners[i][1])
    return {
      letter,
      label: (letter ?? kind ?? '?') + (attitude ?? ''),
      mod: each((t, c) => modalityOf(c.corners[i], t.mod)),
      twice: each((_, c) => {
        const last = c.sides.find((s) => s.rank === 3)!
        return c.corners[i] !== last.observer && c.corners[i] !== last.decider
      }),
    }
  })
  const sides = [0, 1, 2, 3].map((i) => ({ animal: each((_, c) => c.sides[i].animal), rank: each((_, c) => c.sides[i].rank) }))
  const rows = [0, 1, 2, 3].map((rank) => {
    const side = (c: (typeof charts)[number]) => c.sides.find((s) => s.rank === rank)!
    return {
      animals: [...new Set(matches.map((t) => t.order[rank] as Animal))],
      mods: each((_, c) => side(c).mods),
      fns: (['observer', 'decider'] as const).map((part) => ({ fn: each((_, c) => side(c)[part]), savior: each((t, c) => t.saviors.includes(side(c)[part])) })),
    }
  })
  const [o1, o2, o3, o4] = rows.map((row) => (row.animals.length === 1 ? row.animals[0] : '?'))
  const code = `${each((t) => t.mod[0]) ?? '?'}${each((t) => t.mod[1]) ?? '?'} ${corners[0].label}/${corners[1].label} ${o1}${o2}/${o3}(${o4})`
  return { corners, sides, rows, code }
}
export type Shape = ReturnType<typeof shapeOf>

// The Academy's five trait scales: left pole, right pole, and how many ranks the scale has.
const SCALES = [['Introversion', 'Extroversion', 512], ['Organize', 'Gather', 512], ['Sensory', 'Intuition', 128], ['Feeling', 'Thinking', 128], ['Feminine', 'Masculine', 512]] as const
const table: Record<string, number[]> = ranks

// These two repeat `percentage` and `pole` in server/spectra.ts, which cannot be loaded in the
// browser because it reaches the database. Rank one reads as 100, and 100 stays in the last bar.
const percentage = (rank: number, total: number) => (rank === 1 ? 100 : Math.round((100 - (rank / total) * 100 + Number.EPSILON) * 10) / 10)
function pole(values: number[], total: number): TraitPole {
  const best = Math.min(...values)
  const worst = Math.max(...values)
  const bins = new Set(values.map((rank) => Math.min(15, Math.floor(percentage(rank, total) / 6.25))))
  return { best, worst, total, low: percentage(worst, total), high: percentage(best, total), bins: [...bins].sort((a, b) => a - b) }
}

// Where each chart falls on every trait. A partial chart gives the range of the types it could be.
export const traitRows = (groups: readonly { label: string; matches: readonly ParsedType[] }[]): SpectrumRow[] =>
  SCALES.map(([left, right, total], axis) => ({
    left,
    right,
    points: groups.map(({ label, matches }) => {
      const values = matches.map((t) => table[normalizeCode(codeOf(t))][axis])
      const rightPole = pole(values, total)
      return { label, low: rightPole.low, high: rightPole.high, rightPole, leftPole: pole(values.map((rank) => total + 1 - rank), total) }
    }),
  }))

const LISTED = 8

// The chart in words, for the assistant: its code, the coins flipped, the coins that follow from
// them, what is still open and how many types remain. At most 2500 characters.
export function summaryOf(selection: Selection): string {
  const matches = matchesOf(selection)
  const { code, rows } = shapeOf(matches)
  const flipped = COINS.filter((c) => selection[c.id])
  const implied = COINS.filter((c) => !selection[c.id] && settled(matches, c))
  const open = COINS.filter((c) => !settled(matches, c))
  const list = (coins: readonly Coin[], say: (c: Coin) => string) => (coins.length ? coins.map(say).join('; ') : 'none')
  return [
    'Type chart the visitor is building by flipping OPS coins.',
    matches.length === 1
      ? `Chart: ${codeOf(matches[0])}. Fully resolved: 1 of 512 types.`
      : `Chart: ${code} (? marks what is unknown). Partial: ${matches.length} of 512 types are still possible.`,
    `Coins selected (${flipped.length}): ${list(flipped, (c) => `${c.name} = ${selection[c.id]}`)}.`,
    `Coins that follow from those (${implied.length}): ${list(implied, (c) => `${c.name} = ${settled(matches, c)}`)}.`,
    `Coins still unknown (${open.length}): ${list(open, (c) => `${c.name} (${c.options.join(' or ')})`)}.`,
    `Animal stack, first to last: ${rows.map((row) => row.animals.map((a) => ANIMALS[a].name).join(' or ')).join(', ')}.`,
    ...(matches.length > 1 && matches.length <= LISTED ? [`Possible types: ${matches.map(codeOf).join(', ')}.`] : []),
  ].join('\n').slice(0, 2500)
}

// A checklist can start from individual switches or from any unambiguous part of
// an OPS code. Only flip coins shared by every matching type. Leave implications
// to CoinSwitch so changing a Savior doesn't pin a dependent Animal by mistake.
export function checklistSeed(raw: string): Selection | null {
  const value = raw.trim()
  if (!value || value === 'blank') return {}
  const selection: Selection = {}
  const code = normalizeCode(value)
  const match = /^([MF?]{2})?([NSTF?][IE?](?:[NSTF?][IE?])?)?([BCPS?]{1,4})?$/.exec(code)
  if (match && /[A-Z]/.test(code)) {
    const [, mod = '', pair = '', order = ''] = match
    const fits = (mask: string, actual: string) => [...mask].every((c, i) => c === '?' || c === actual[i])
    const types = TYPES.filter(t => fits(mod, t.mod) && fits(pair, t.saviors.join('').toUpperCase()) && fits(order, t.order))
    if (!types.length) return null
    for (const coin of COINS) {
      const option = settled(types, coin)
      if (option && !settled(matchesOf(selection), coin)) selection[coin.id] = option
    }
    // Some constraints (e.g. an isolated last position) can't be represented by switches.
    return matchesOf(selection).length === types.length ? selection : null
  }
  for (const part of value.split(',')) {
    const option = part.trim()
    const coins = COINS.filter(c => c.options.some(o => o === option))
    if (coins.length !== 1 || selection[coins[0].id]) return null
    selection[coins[0].id] = option
  }
  return matchesOf(selection).length ? selection : null
}
