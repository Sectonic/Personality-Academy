import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { COINS } from './coins'
import { codeOf } from './ops'
import { SearchFilters } from './SearchFilters'
import { chosenIn, labelOf, readPlace, requestOf, typesOf } from './search-filter'
import type { Filter } from './search-filter'
import { pagination } from './server/people'

test('an address keeps every real filter and drops whatever is not one', () => {
  const place = { lead: 'Observer', de: 'Feminine', first: 'C', last: 'B', social: 2, name: 'Will', page: 3 }
  expect(readPlace(place)).toEqual(place as never)
  expect(readPlace({ lead: 'Boss', first: 'X', social: 9, name: '   ', page: -2, path: 'fieldwork' })).toEqual({})
  expect(readPlace({ page: 1 })).toEqual({})
  // The router reads a name made of digits as a number.
  expect(readPlace({ name: 50 })).toEqual({ name: '50' })
  expect(readPlace({ name: 'a'.repeat(300) }).name).toHaveLength(100)
})

test('coins and Animal places narrow the 512 types together', () => {
  expect(typesOf({})).toHaveLength(512)
  expect(typesOf({ name: 'Will', social: 2 })).toHaveLength(512)
  const left = typesOf({ first: 'C', last: 'B', judgment: 'Thinking' })
  expect(left.length).toBeGreaterThan(0)
  for (const type of left) {
    expect(type.order).toMatch(/^C..B$/)
    expect(type.saviors.some((fn) => fn[0] === 'T')).toBe(true)
  }
  // Every one of them, not only some.
  expect(left).toHaveLength(typesOf({}).filter((t) => /T/.test(codeOf(t)) && /^C..B$/.test(t.order)).length)
  expect(typesOf({ first: 'S', last: 'S' })).toEqual([])
})

test('the people API accepts what Type Search sends, and refuses a coin that is not real', () => {
  const every = Object.fromEntries(COINS.map((coin) => [coin.id, coin.options[0]]))
  const sent = JSON.parse(JSON.stringify(requestOf(readPlace({ ...every, first: 'S', last: 'P', social: 1, name: 'will', page: 2 }))))
  expect(pagination.parse(sent)).toEqual({ query: { name: 'will', animals: 'S', lastAnimal: 'P', social: 1 }, selection: every, offset: 12, recent: false } as never)
  expect(pagination.parse(JSON.parse(JSON.stringify(requestOf({}))))).toEqual({ query: {}, selection: {}, offset: 0, recent: true })
  for (const selection of [{ lead: 'Boss' }, { boss: 'Observer' }, { lead: ['Observer'] }]) expect(pagination.safeParse({ query: {}, selection }).success).toBe(false)
})

const draw = (filter: Filter, open: boolean) =>
  renderToStaticMarkup(<SearchFilters filter={filter} total={73} open={open} onOpen={() => {}} onChange={() => {}} onClear={() => {}} clears={0} toggle={{ current: null }} />)

test('the panel offers every filter and rules out answers no type has', () => {
  const html = draw({ first: 'S' }, true)
  expect(html.match(/type="radio"/g)).toHaveLength(COINS.length * 2)
  expect(html.match(/aria-pressed=/g)).toHaveLength(12)
  expect(html).toMatch(/<button[^>]*aria-label="Sleep first"[^>]*aria-pressed="true"|<button[^>]*aria-pressed="true"[^>]*aria-label="Sleep first"/)
  const last = html.match(/<button[^>]*aria-label="Sleep last"[^>]*>/)![0]
  expect(last).toContain('Not possible with the other filters')
  expect(html).toContain('aria-label="Filters, 1 on"')
})

test('a closed panel lists what is on, each removable, with the count of people', () => {
  const filter: Filter = { lead: 'Observer', sensory: 'Masculine', last: 'B', social: 2, name: 'Will' }
  const html = draw(filter, false)
  expect(chosenIn(filter).map((id) => labelOf(id, filter))).toEqual(['Observer lead', 'Masculine Sensory', 'Blast last', 'Social Type 2'])
  for (const label of ['Observer lead', 'Masculine Sensory', 'Blast last', 'Social Type 2']) expect(html).toContain(`aria-label="Remove ${label}"`)
  expect(html).toContain('73 people')
  expect(html).toContain('Clear all')
  expect(draw({}, false)).not.toContain('Clear all')
})
