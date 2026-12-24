import { functions, modalities } from './codec'
import { COINS, TYPES, matchesOf } from './coins'
import type { CoinId, Selection } from './coins'
import type { ParsedType, Search } from './contracts'
import { ANIMALS, LETTERS, ORDERS, orderCode } from './ops'
import type { Animal, Letter } from './ops'

// What Type Search is showing. It is the page's address (`/app/search?lead=Observer&last=B&page=2`),
// so Back, a reload and a copied link all return to it. A key that is absent is not filtered on.
export type Place = Selection & { first?: Animal; last?: Animal; social?: 1 | 2 | 3 | 4; name?: string; page?: number }
export type Filter = Omit<Place, 'page'>
export type FilterId = Exclude<keyof Filter, 'name'>

export const SIZE = 12
export const NAME_MAX = 100
export const STACK = ['S', 'C', 'B', 'P'] as const satisfies readonly Animal[]
export const SOCIAL = [1, 2, 3, 4] as const

export const OPTIONS = {
  ...(Object.fromEntries(COINS.map((coin) => [coin.id, coin.options])) as unknown as Record<CoinId, readonly string[]>),
  first: STACK,
  last: STACK,
  social: SOCIAL,
} satisfies Record<FilterId, readonly (string | number)[]>
const IDS = Object.keys(OPTIONS) as FilterId[]

// An address can be typed by hand. Whatever names nothing real is left out.
export function readPlace(raw: Record<string, unknown>): Place {
  const chosen = IDS.filter((id) => (OPTIONS[id] as readonly unknown[]).includes(raw[id])).map((id) => [id, raw[id]])
  // The router reads `name=50` as a number.
  const name = typeof raw.name === 'string' || typeof raw.name === 'number' ? String(raw.name).trim().slice(0, NAME_MAX).trim() : ''
  const page = Number(raw.page)
  return { ...Object.fromEntries(chosen), ...(name && { name }), ...(Number.isInteger(page) && page > 1 && page <= 5000 && { page }) }
}

// The filters switched on, in the order the panel shows them. The name is not one of them.
export const chosenIn = (filter: Filter) => IDS.filter((id) => filter[id] !== undefined)

const coinsOf = (filter: Filter): Selection => Object.fromEntries(COINS.filter((c) => filter[c.id]).map((c) => [c.id, filter[c.id]]))

// The legal types a filter leaves. The name and the Social Type say nothing about the type.
export const typesOf = (filter: Filter) =>
  matchesOf(coinsOf(filter)).filter((t) => (!filter.first || t.order[0] === filter.first) && (!filter.last || t.order[3] === filter.last))

// What the people API is asked for. A name puts the closest match first. Otherwise the most
// recently added come first.
export function requestOf({ page = 1, ...filter }: Place) {
  const { name, first, last, social } = filter
  return {
    query: { name, animals: first, lastAnimal: last, social },
    selection: coinsOf(filter),
    offset: (page - 1) * SIZE,
    recent: !name,
  }
}

// A coin's answer where its row does not say which coin it is.
const COIN_LABEL: Partial<Record<CoinId, (option: string) => string>> = {
  lead: (option) => `${option} lead`,
  info: (option) => (option === 'Consume' ? 'Consume over Blast' : 'Blast over Consume'),
  energy: (option) => (option === 'Sleep' ? 'Sleep over Play' : 'Play over Sleep'),
  dominant: (option) => `${option} dominant`,
  sensory: (option) => `${option} Sensory`,
  de: (option) => `${option} De`,
}
export function labelOf(id: FilterId, filter: Filter): string {
  if (id === 'first' || id === 'last') return `${ANIMALS[filter[id]!].name} ${id}`
  if (id === 'social') return `Social Type ${filter.social}`
  return COIN_LABEL[id]?.(filter[id]!) ?? filter[id]!
}

// Sets of the 512 types, one bit each, so two sets can be compared and intersected at once.
const setOf = (fits: (t: ParsedType) => boolean) => BigInt('0b' + TYPES.map((t) => (fits(t) ? 1 : 0)).join(''))
const single = (id: FilterId, value: unknown) => {
  const types = new Set(typesOf({ [id]: value }))
  return setOf((t) => types.has(t))
}

type Name = { label: string; code?: boolean }
const listNames = () => {
  const names = new Map<bigint, Name>()
  // The first name given to a set is the one it keeps.
  const add = (set: bigint, label: string, code?: boolean) => void (set && !names.has(set) && names.set(set, { label, code }))
  for (const id of IDS) if (id !== 'social') for (const value of OPTIONS[id]) add(single(id, value), labelOf(id, { [id]: value }))

  const observing = setOf((t) => 'NS'.includes(t.saviors[0][0]))
  for (const need of ['Oi', 'Oe', 'Di', 'De'] as const) {
    const id = need[0] === 'O' ? 'observing' : 'deciding'
    add(single(id, need) & (need[0] === 'O' ? observing : ~observing), `${need} lead`)
  }
  for (const letter of ['N', 'S', 'T', 'F'] as const satisfies readonly Letter[]) add(setOf((t) => t.saviors[0][0] === letter), `${LETTERS[letter]} lead`)
  for (const fn of functions) {
    add(setOf((t) => t.saviors[0] === fn), `${fn} lead`)
    add(setOf((t) => t.saviors.includes(fn)), `${fn} Savior`)
  }
  for (const o of 'NS') for (const d of 'TF') add(setOf((t) => t.saviors.some((fn) => fn[0] === o) && t.saviors.some((fn) => fn[0] === d)), o + d)

  // The parts of a type code, alone and side by side, up to the whole code.
  const everyone = setOf(() => true)
  const mods = modalities.map((mod) => [setOf((t) => t.mod === mod), mod] as const)
  const pairs = functions.flatMap((a) => functions.map((b) => [setOf((t) => t.saviors[0] === a && t.saviors[1] === b), `${a}/${b}`] as const))
  const orders = ORDERS.map((order) => [setOf((t) => t.order === order), orderCode(order)] as const)
  for (const [m, mod] of [[everyone, ''] as const, ...mods])
    for (const [p, pair] of [[everyone, ''] as const, ...pairs])
      for (const [o, order] of [[everyone, ''] as const, ...orders]) if (mod || pair || order) add(m & p & o, [mod, pair, order].filter(Boolean).join(' '), true)

  for (const fn of functions) for (const other of functions) if ('NS'.includes(fn[0])) add(setOf((t) => t.saviors.includes(fn) && t.saviors.includes(other)), `${fn} + ${other}`)
  for (const start of new Set(ORDERS.map((order) => order.slice(0, 2)))) add(setOf((t) => t.order.startsWith(start)), `${start} first`)
  return names
}
let names: Map<bigint, Name> | undefined

export type Chip = Name & { ids: FilterId[] }
// The filters in as few words as say exactly the same thing. Each chip covers some of the filters,
// and names precisely the types those leave, so nothing is lost and removing one lifts all it covers.
// A whole type is one chip. `Oi` with an Observer lead is `Oi lead`: either alone would say less.
export function chipsOf(filter: Filter): Chip[] {
  names ??= listNames()
  const ids = chosenIn(filter).filter((id) => id !== 'social')
  const sets = [0n]
  const named: (Name | undefined)[] = []
  // The best way to cover each combination of filters: the fewest chips, then the fewest letters.
  const best: { chips: Chip[]; length: number }[] = [{ chips: [], length: 0 }]
  for (let mask = 1; mask < 1 << ids.length; mask++) {
    const low = mask & -mask
    sets[mask] = mask === low ? single(ids[31 - Math.clz32(low)], filter[ids[31 - Math.clz32(low)]]) : sets[mask ^ low] & sets[low]
    named[mask] = names.get(sets[mask])
    // The lowest filter is always in one chip, so trying each chip that can hold it tries them all.
    for (let part = mask; part; part = (part - 1) & mask) {
      const name = part & low ? named[part] : undefined
      if (!name) continue
      const rest = best[mask ^ part]
      const length = rest.length + name.label.length
      const now = best[mask]
      if (!now || rest.chips.length + 1 < now.chips.length || (rest.chips.length + 1 === now.chips.length && length < now.length))
        best[mask] = { chips: [{ ...name, ids: ids.filter((_, i) => part & (1 << i)) }, ...rest.chips], length }
    }
  }
  const { chips } = best[(1 << ids.length) - 1]
  return filter.social ? [...chips, { label: labelOf('social', filter), ids: ['social'] }] : chips
}

// The same filters as the assistant's own people search takes them. That search has no field for a
// single modality or for some Animal coins, and then `exact` is false: it finds everyone here and more.
export const toolQueryOf = (filter: Filter) => toolQueryFor(typesOf(filter), coinsOf(filter), filter.name, filter.social)
export function toolQueryFor(types: readonly ParsedType[], chosen: Selection, name?: string, social?: number): { query: Search; exact: boolean } {
  if (!types.length) return { query: { name, social }, exact: false }
  const agreed = <T>(read: (t: ParsedType) => T) => (types.every((t) => read(t) === read(types[0])) ? read(types[0]) : undefined)
  const [first, second, mod] = [agreed((t) => t.saviors[0]), agreed((t) => t.saviors[1]), agreed((t) => t.mod)]
  const animals = types[0].order.slice(0, [4, 3, 2, 1, 0].find((n) => agreed((t) => t.order.slice(0, n)) !== undefined))
  const lastAnimal = animals.length < 4 ? (agreed((t) => t.order[3]) as Animal | undefined) : undefined
  const letter = (word?: string) => (word === 'Intuition' ? 'N' : word?.[0])
  const coins = first && second ? [] : ([chosen.lead, chosen.observing, chosen.deciding, letter(chosen.perception), letter(chosen.judgment)].filter(Boolean) as NonNullable<Search['coins']>)
  const reach = TYPES.filter(
    (t) =>
      (!first || t.saviors[0] === first) && (!second || t.saviors[1] === second) && (!mod || t.mod === mod) && t.order.startsWith(animals) && (!lastAnimal || t.order[3] === lastAnimal) &&
      coins.every((coin) => (coin === 'Observer' || coin === 'Decider' ? 'NS'.includes(t.saviors[0][0]) === (coin === 'Observer') : t.saviors.some((fn) => (coin.length === 1 ? fn[0] === coin : ('NS'.includes(fn[0]) ? 'O' : 'D') + fn[1] === coin)))),
  )
  return { query: { name, social, mod, first, second, ...(coins.length && { coins }), ...(animals && { animals }), lastAnimal }, exact: reach.length === types.length }
}
