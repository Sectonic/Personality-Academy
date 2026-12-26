import { allTypes, normalizeCode, parseType } from './codec'
import { ANIMALS, LETTERS, chartOf, codeOf, modalityOf, possibleOrders } from './ops'
import type { Animal, Letter } from './ops'
import type { ParsedType } from './contracts'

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
      fns: (['observer', 'decider'] as const).map((part) => ({ fn: each((_, c) => side(c)[part]), mod: each((t, c) => modalityOf(side(c)[part], t.mod)), savior: each((t, c) => t.saviors.includes(side(c)[part])) })),
    }
  })
  const [o1, o2, o3, o4] = rows.map((row) => (row.animals.length === 1 ? row.animals[0] : '?'))
  const code = `${each((t) => t.mod[0]) ?? '?'}${each((t) => t.mod[1]) ?? '?'} ${corners[0].label}/${corners[1].label} ${o1}${o2}/${o3}(${o4})`
  return { corners, sides, rows, code }
}
export type Shape = ReturnType<typeof shapeOf>

// The types a teaching diagram stands for: the first Savior, the second when it is given, and the
// Animal order when it is given. Each Savior is said at its own level, as a function (Ni), a need
// (Oi), a letter (N) or only O or D, with `m` or `f` in front when its modality is known. So Oi,mF is
// an Oi lead whose second Savior is a masculine Feeling. A complete type code stands for itself.
const SAVIOR = /^([mf])?([NSTFOD][ie]?)$/
export function sketchOf(raw: string): readonly ParsedType[] | null {
  const whole = parseType(raw)
  if (whole) return TYPES.filter((t) => codeOf(t) === codeOf(whole))
  const parts = raw.split(',').map((part) => part.trim())
  const order = /^[BCPS/()]{4,}$/.test(parts.at(-1)!) ? parts.pop()!.replace(/[/()]/g, '') : undefined
  const saviors = parts.map((part) => SAVIOR.exec(part))
  if (!parts.length || parts.length > 2 || saviors.includes(null)) return null
  const fits = (t: ParsedType, i: number) => {
    const fn = t.saviors[i]
    const [, mod, name] = saviors[i]!
    const side = observes(fn) ? 'O' : 'D'
    return [fn, side + fn[1], fn[0], side].includes(name) && (!mod || modalityOf(fn, t.mod).toLowerCase() === mod)
  }
  const types = TYPES.filter((t) => saviors.every((_, i) => fits(t, i)) && (!order || t.order === order))
  return types.length ? types : null
}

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
    `Only possible Animal orders: ${possibleOrders(matches).join(', ')}.`,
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
