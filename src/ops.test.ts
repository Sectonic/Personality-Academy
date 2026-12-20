import { expect, test } from 'bun:test'
import { ANIMALS, EXAMPLE, ORDERS, PEOPLE, PERSON_IDS, chartOf, codeOf, demonOf, modalityOf, energyOf, energyRank, orderCode, peopleIn, placeOf, spectrumAt, stackOf, validStack } from './ops'

test('the typed people keep their recorded codes, and every stack is legal', () => {
  expect(PERSON_IDS.map((id) => `${PEOPLE[id].name}: ${codeOf(PEOPLE[id])} #${PEOPLE[id].social}`)).toEqual([
    'Ryan Gosling: FF Fi/Si SC/B(P) #1',
    'Will Smith: MF Fe/Se PB/C(S) #2',
    'Kristen Stewart: FM Te/Se PC/S(B) #3',
    'Keanu Reeves: FF Ti/Se CS/P(B) #4',
  ])
  for (const id of PERSON_IDS) expect(validStack(PEOPLE[id])).toBe(true)
  expect(codeOf(EXAMPLE)).toBe('MF Ti/Ne CP/S(B)')
  expect(validStack({ ...EXAMPLE, order: 'SCBP' })).toBe(true)
  expect(validStack({ ...EXAMPLE, order: 'PCSB' })).toBe(false)
  expect(validStack({ ...EXAMPLE, order: 'CBSP' })).toBe(false)
})

test('every person has a directory portrait and outside links', () => {
  for (const id of PERSON_IDS) {
    const p = PEOPLE[id]
    expect(p.photo.src).toBe(`/api/people?featured=${id}&size=profile`)
    expect(p.interview).toStartWith('https://www.youtube.com/watch?v=')
    expect(p.wikipedia).toBe(`https://en.wikipedia.org/wiki/${p.name.replace(' ', '_')}`)
  }
})

test('people are found in a question by surname, in listed order', () => {
  expect(peopleIn('Compare Kristen Stewart and Will Smith.')).toEqual(['will-smith', 'kristen-stewart'])
  expect(peopleIn('show me keanu reeves')).toEqual(['keanu-reeves'])
  expect(peopleIn('What will my type be?')).toEqual([])
})

test('the sixteen Animal orders are ranked by energy with no ties, each opening with one energy and one info Animal', () => {
  expect(ORDERS).toHaveLength(16)
  expect(new Set(ORDERS).size).toBe(16)
  for (const o of ORDERS) expect(ANIMALS[o[0] as 'S'].kind).not.toBe(ANIMALS[o[1] as 'S'].kind)
  expect(ORDERS[0]).toBe('SCBP')
  expect(ORDERS.slice(-3)).toEqual(['PBSC', 'BPCS', 'PBCS'])
  expect(energyRank('CPSB')).toBe(8)
  for (const id of PERSON_IDS) expect(ORDERS).toContain(PEOPLE[id].order as (typeof ORDERS)[number])
})

test('the ranking sits on a bell curve: symmetric, dense in the middle, with PB/C(S) alone at the extroverted end', () => {
  const pct = ORDERS.map(energyOf)
  expect(pct).toEqual([-100, -71, -54, -42, -31, -22, -13, -4, 4, 13, 22, 31, 42, 54, 71, 100])
  expect(pct).toEqual([...pct].reverse().map((v) => -v))
  expect(new Set(pct).size).toBe(16)
  const gaps = pct.slice(1).map((v, i) => v - pct[i])
  expect(gaps.slice(0, 7)).toEqual([...gaps.slice(0, 7)].sort((a, b) => b - a))
  expect(Math.min(...gaps)).toBe(gaps[7])
  expect(spectrumAt('SCBP')).toBe(0)
  expect(spectrumAt('PBCS')).toBe(100)
  expect(ORDERS.filter((o) => spectrumAt(o) === 100)).toEqual(['PBCS'])
  expect(ORDERS.at(-2)).toBe('BPCS')
  expect(spectrumAt('BPCS')).toBe(85.5)
})

test('the chart runs first, second, last, third, and names the Animal on every side', () => {
  const { corners, sides } = chartOf(EXAMPLE)
  expect(corners).toEqual(['Ti', 'Ne', 'Fe', 'Si'])
  expect(demonOf('Ti')).toBe('Fe')
  expect(sides.map((s) => s.animal)).toEqual(['C', 'P', 'B', 'S'])
  expect(sides.map((s) => s.rank)).toEqual([0, 1, 3, 2])
  expect(sides[0]).toMatchObject({ observer: 'Ne', decider: 'Ti', mods: 'FM' })
  expect(chartOf(PEOPLE['ryan-gosling']).corners).toEqual(['Fi', 'Si', 'Te', 'Ne'])
})

test('the stack runs first to last with its modalities and function pair', () => {
  expect(stackOf(EXAMPLE).map((r) => `${r.animal} ${r.mods} ${r.observer}${r.decider}`)).toEqual(['C FM NeTi', 'P FF NeFe', 'S MM SiTi', 'B MF SiFe'])
  expect(stackOf(PEOPLE['ryan-gosling']).map((r) => `${r.animal} ${r.observer}${r.decider}`)).toEqual(['S SiFi', 'C NeFi', 'B SiTe', 'P NeTe'])
})

test('modality follows the sensory and De letters, and flips across each axis', () => {
  expect((['Ti', 'Ne', 'Fe', 'Si'] as const).map((f) => modalityOf(f, 'MF'))).toEqual(['M', 'F', 'F', 'M'])
  expect((['Fi', 'Se', 'Te', 'Ni'] as const).map((f) => modalityOf(f, 'FF'))).toEqual(['M', 'F', 'F', 'M'])
})

test('the scale labels ordinal positions without implying a measured percentage', () => {
  expect(orderCode('CPSB')).toBe('CP/S(B)')
  expect(placeOf('SCBP')).toBe('Position 1 of 16')
  expect(placeOf('CPSB')).toBe('Position 8 of 16')
  expect(placeOf('BPCS')).toBe('Position 15 of 16')
  expect(placeOf('PBCS')).toBe('Position 16 of 16')
})
