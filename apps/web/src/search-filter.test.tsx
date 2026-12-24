import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { COINS, TYPES } from './coins'
import { SocialMark } from './diagrams'
import { entryContext } from './entry'
import { codeOf } from './ops'
import { describeOrigin } from './origin'
import { readLayout } from './layout-lab'
import type { Layout } from './layout-lab'
import { SearchFilters } from './SearchFilters'
import { chipsOf, chosenIn, readPlace, requestOf, typesOf } from './search-filter'
import type { Filter } from './search-filter'
import { pagination } from './server/people'
import { modelMessages } from './server/turn'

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

const draw = (filter: Filter, open: boolean, layout?: Layout) =>
  renderToStaticMarkup(<SearchFilters layout={layout} filter={filter} total={73} open={open} onOpen={() => {}} onChange={() => {}} onClear={() => {}} clears={0} toggle={{ current: null }} />)

test('the panel offers every filter and rules out answers no type has', () => {
  const html = draw({ first: 'S' }, true)
  expect(html.match(/type="radio"/g)).toHaveLength(COINS.length * 2)
  expect(html.match(/aria-pressed=/g)).toHaveLength(12)
  expect(html).toMatch(/<button[^>]*aria-label="Sleep first"[^>]*aria-pressed="true"|<button[^>]*aria-pressed="true"[^>]*aria-label="Sleep first"/)
  const last = html.match(/<button[^>]*aria-label="Sleep last"[^>]*>/)![0]
  expect(last).toContain('Not possible with the other filters')
  expect(html).toContain('aria-label="Filters, 1 on"')
})

const every = (type: (typeof TYPES)[number]): Filter => ({ ...Object.fromEntries(COINS.map((coin) => [coin.id, coin.read(type)])), first: type.order[0] as 'S', last: type.order[3] as 'S' })
const labels = (filter: Filter) => chipsOf(filter).map((chip) => chip.label)

test('filters collapse to the fewest names that mean the same', () => {
  expect(labels({ lead: 'Observer', perception: 'Intuition', last: 'B' })).toEqual(['Intuition lead', 'Blast last'])
  expect(labels({ lead: 'Observer', observing: 'Oi' })).toEqual(['Oi lead'])
  // Oi alone does not say who leads, so it must not read like the one above.
  expect(labels({ observing: 'Oi' })).toEqual(['Oi'])
  expect(labels({ perception: 'Intuition', judgment: 'Feeling' })).toEqual(['NF'])
  expect(labels({ sensory: 'Masculine', de: 'Feminine' })).toEqual(['MF'])
  expect(labels({ observing: 'Oi', deciding: 'De', first: 'B' })).toEqual(['Blast first'])
  expect(chipsOf({})).toEqual([])
  for (const type of TYPES.filter((_, i) => i % 37 === 0)) expect(labels({ ...every(type), social: 2 })).toEqual([codeOf(type), 'Social Type 2'])
})

test('collapsed chips cover each filter once, and removing one lifts exactly what it says', () => {
  TYPES.filter((_, i) => i % 23 === 0).forEach((type, n) => {
    const all = Object.entries(every(type))
    const filter: Filter = Object.fromEntries(all.filter((_, i) => (n * 7 + i * 5) % 3))
    const chips = chipsOf(filter)
    expect(chips.flatMap((chip) => chip.ids).sort()).toEqual(chosenIn(filter).sort())
    expect(chips.length).toBeLessThanOrEqual(chosenIn(filter).length)
    for (const chip of chips) {
      const left: Filter = Object.fromEntries(Object.entries(filter).filter(([id]) => !chip.ids.includes(id as never)))
      expect(chipsOf(left)).toHaveLength(chips.length - 1)
    }
  })
})

test('one whole type is one chip while the button counts every filter', () => {
  const type = TYPES.find((t) => codeOf(t) === 'FF Ni/Te BP/C(S)')!
  const html = draw(every(type), false)
  expect(html.match(/aria-label="Remove /g)).toHaveLength(1)
  expect(html).toContain('aria-label="Remove FF Ni/Te BP/C(S)"')
  expect(html).toContain('aria-label="Filters, 12 on"')
  expect(html).toContain('73 people')
  expect(draw({}, false)).not.toContain('Clear all')
})

test('with the name inside Filters, it is counted, shown as a chip and removed like any other filter', () => {
  const filter: Filter = { name: 'will', lead: 'Observer' }
  const closed = draw(filter, false, 'b')
  expect(closed).toContain('aria-label="Filter by name or type, 2 on"')
  expect(closed).toContain('aria-label="Remove will"')
  expect(closed).toContain('aria-label="Remove Observer lead"')
  // Its field is in the panel, which is shut.
  expect(closed.indexOf('aria-label="Search by name"')).toBeGreaterThan(closed.indexOf('hidden=""'))
  expect(draw(filter, true, 'b')).toContain('Show 73 people')
  // As it was: the field stands on its own and says itself what is in it.
  expect(draw(filter, false)).toContain('aria-label="Filters, 1 on"')
  expect(draw(filter, false)).not.toContain('Remove will')
})

test('only the two trial layouts can be asked for', () => {
  expect([readLayout('a'), readLayout('b'), readLayout('c'), readLayout(undefined)]).toEqual(['a', 'b', undefined, undefined])
})

test('Social Type is chosen by the mark the person cards use', () => {
  const html = draw({}, true)
  for (const level of [1, 2, 3, 4] as const) expect(html).toContain(renderToStaticMarkup(<SocialMark level={level} />))
})

test('a chat from Type Search carries its filters to the assistant in words, and only its place to the label', () => {
  const filter: Filter = { name: 'jo', lead: 'Observer', perception: 'Intuition', last: 'B', social: 2 }
  const entry = entryContext.parse({ kind: 'search', page: 1, people: ['Jo A'], total: 4, filter })
  const [sent] = modelMessages([{ role: 'user', content: 'What do these people share?' }], entry)
  const words = String(sent.content)
  const data = JSON.parse(words.slice(words.indexOf('{'), words.indexOf('\n\nQuestion')))
  expect(data).toEqual({
    kind: 'search', page: 1, people: ['Jo A'], total: 4,
    filters: {
      name: 'jo', selected: ['Observer lead', 'Intuition', 'Blast last', 'Social Type 2'], summary: ['Intuition lead', 'Blast last', 'Social Type 2'],
      searchPeople: { name: 'jo', coins: ['Observer', 'N'], lastAnimal: 'B', social: 2 }, exact: true,
    },
  })
  // The label in the chat says none of this.
  expect(describeOrigin(entry)).toEqual({ place: 'Type Search' })
  for (const bad of [{ lead: 'Boss' }, { boss: 'Observer' }, { name: 'x'.repeat(101) }, { social: 5 }])
    expect(entryContext.safeParse({ kind: 'search', page: 1, people: [], filter: bad }).success).toBe(false)
})
