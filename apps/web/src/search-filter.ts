import { COINS, matchesOf } from './coins'
import type { CoinId, Selection } from './coins'
import { ANIMALS } from './ops'
import type { Animal } from './ops'

// What Type Search is showing. It is the page's address (`/app/search?lead=Observer&last=B&page=2`),
// so Back, a reload and a copied link all return to it. A key that is absent is not filtered on.
export type Place = Selection & { first?: Animal; last?: Animal; social?: 1 | 2 | 3 | 4; name?: string; page?: number }
export type Filter = Omit<Place, 'page'>
export type FilterId = Exclude<keyof Filter, 'name'>

export const SIZE = 12
export const NAME_MAX = 100
export const STACK = ['S', 'C', 'B', 'P'] as const satisfies readonly Animal[]
export const SOCIAL = [1, 2, 3, 4] as const

const OPTIONS = {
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
