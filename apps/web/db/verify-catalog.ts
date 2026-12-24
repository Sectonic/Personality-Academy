import './require-local'
import { strict as assert } from 'node:assert'
import { localPassages } from '../src/server/catalog'
import { db } from '../src/server/db'
import { search } from '../src/server/people'
import { COINS, TYPES } from '../src/coins'
import { meets } from '../src/people-filter'
import { readPlace, requestOf, toolQueryOf, typesOf } from '../src/search-filter'
import { codeOf } from '../src/ops'

try {
  const terms = await localPassages('DA', 'glossary')
  assert.equal(terms[0].title, 'Double Activated')
  assert.equal((await localPassages('flimbulation', 'glossary')).length, 0)
  for (const source of ['ebook', 'library'] as const) {
    const [hit] = await localPassages('double activated', source)
    assert.equal(hit.kind, source)
    assert(hit.excerpt.length > 0)
    if (source === 'ebook') assert.equal(hit.startLine, 1)
  }
  const twins = await search({ mod: 'FF', first: 'Ni', second: 'Te', animals: 'BPCS' })
  assert(twins.total > 4 && twins.people.every((p) => p.code === 'FF Ni/Te BP/C(S)'))
  const page = await search({ coins: ['Oe', 'T'], mod: 'MF', animals: 'P' })
  assert(
    page.total > 0 &&
      page.people.every((p) => p.type?.saviors.includes('Te') && p.type.order[0] === 'P' && p.type.mod === 'MF'),
  )
  for (const lead of ['Observer', 'Decider'] as const) {
    const results = await search({ coins: [lead] })
    assert(
      results.total > 0 &&
        results.people.every((p) => p.type && 'NS'.includes(p.type.saviors[0][0]) === (lead === 'Observer')),
    )
  }
  // Type Search's own filters, through the request it sends.
  const find = (raw: Record<string, unknown>) => {
    const { query, selection, offset, recent } = requestOf(readPlace(raw))
    return search(query, offset, 12, recent, selection)
  }
  const everyone = (await find({})).total
  // Each coin splits the whole directory in two, so no one is lost or counted twice.
  for (const { id, options } of COINS) {
    const [a, b] = await Promise.all(options.map((option) => find({ [id]: option })))
    assert(a.total > 0 && b.total > 0)
    assert.equal(a.total + b.total, everyone, id)
  }
  // Every filter at once, over every page, against a count made here from the whole directory.
  const choice = { lead: 'Observer', deciding: 'De', dominant: 'Info', last: 'S' }
  const legal = new Set(typesOf(readPlace(choice)).map(codeOf))
  const directory = await db()<{ id: number; name: string; code: string }[]>`select id, name, type_code as code from person where listed`
  const expected = directory.filter((p) => legal.has(p.code)).map((p) => p.id)
  const reached: number[] = []
  for (let page = 1; reached.length < expected.length; page++) {
    const { people, total } = await find({ ...choice, page })
    assert.equal(total, expected.length)
    assert(people.length > 0)
    reached.push(...people.map((p) => p.id))
  }
  assert(expected.length > 12)
  assert.deepEqual(new Set(reached), new Set(expected))
  // A name narrows a type filter, and a Social Type narrows both.
  const named = await find({ name: 'michael jackson', last: 'C', lead: 'Decider', social: 1 })
  assert.deepEqual(named.people.map((p) => p.name), ['Michael Jackson'])
  assert.equal((await find({ name: 'michael jackson', lead: 'Observer' })).total, 0)
  assert.equal(reached.length, expected.length)
  // The search handed to the assistant finds exactly the same people.
  for (const raw of [{ lead: 'Observer', perception: 'Intuition', last: 'B' }, { observing: 'Oe', judgment: 'Feeling', sensory: 'Masculine', de: 'Masculine' }, { first: 'C', energy: 'Play', social: 2 }, { dominant: 'Info' }, { de: 'Feminine', lead: 'Decider' }]) {
    const [mine, theirs] = await Promise.all([find(raw), search(toolQueryOf(readPlace(raw)))])
    assert.equal(theirs.total, mine.total, JSON.stringify(raw))
  }
  // Conditions in SQL count who they count here, person by person, with and without a Social Type.
  const recorded = await db()<{ code: string; social: number | null }[]>`select type_code as code, social from person where listed`
  const of = new Map(TYPES.map((t) => [codeOf(t), t]))
  for (const match of [
    [{ anyOf: ['Te Savior'], not: true }],
    [{ anyOf: ['NT'] }, { anyOf: ['Blast last'], not: true }],
    [{ anyOf: ['INTJ', 'INFJ'] }],
    [{ anyOf: ['Jumper', 'Glass lizard'] }, { anyOf: ['Ni/Te', 'MF CP'], not: true }],
    [{ anyOf: ['Social Type 2', 'Social Type 3'] }, { anyOf: ['Thinking'] }],
    [{ anyOf: ['Social Type 4'], not: true }],
    [{ anyOf: ['Jumper', 'Social Type 1'] }],
    [{ anyOf: ['Sleep first'] }, { anyOf: ['Sleep last'] }],
  ])
    assert.equal((await search({ match })).total, recorded.filter((p) => meets(match, of.get(p.code)!, p.social)).length, JSON.stringify(match))
  // A page past the end still says how many there are, and an impossible pair finds no one.
  const beyond = await find({ ...choice, page: 900 })
  assert.deepEqual([beyond.people.length, beyond.total, beyond.next], [0, expected.length, null])
  assert.equal((await find({ first: 'S', last: 'S' })).total, 0)
  console.log(
    'Verified glossary, missing term, book and transcript searches, passage reads, directory coin filters and Type Search.',
  )
} finally {
  await db().end()
}
