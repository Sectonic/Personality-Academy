import { expect, test } from 'bun:test'
import { COINS, TYPES, checklistSeed, matchesOf, settled, shapeOf, summaryOf } from './coins'
import { axes, requestedRows } from './traits'
import type { Selection } from './coins'
import type { ParsedType } from './contracts'
import { entryContext } from './entry'
import { codeOf } from './ops'

const coin = (id: string) => COINS.find((c) => c.id === id)!
const coinsOf = (t: ParsedType): Selection => Object.fromEntries(COINS.map((c) => [c.id, c.read(t)]))
const typeOf = (code: string) => TYPES.find((t) => codeOf(t) === code)!
const TI_NE: Selection = { lead: 'Decider', deciding: 'Di', judgment: 'Thinking', observing: 'Oe', perception: 'Intuition' }

test('the coins describe exactly the 512 types, one each', () => {
  expect(matchesOf({})).toHaveLength(512)
  for (const c of COINS) for (const option of c.options) expect(matchesOf({ [c.id]: option })).toHaveLength(256)
  const readings = new Set(TYPES.map((t) => COINS.map((c) => c.read(t)).join()))
  expect(readings.size).toBe(512)
})

test('coins that cannot go together leave nothing, and the ones that follow are settled', () => {
  const selection: Selection = { info: 'Consume', energy: 'Sleep' }
  const matches = matchesOf(selection)
  expect(settled(matches, coin('deciding'))).toBe('Di')
  expect(matchesOf({ ...selection, deciding: 'De' })).toHaveLength(0)
  expect(settled(matches, coin('lead'))).toBeUndefined()
})

test('every type round-trips through its coins and the drawn code', () => {
  for (const type of TYPES) {
    const matches = matchesOf(coinsOf(type))
    expect(matches).toEqual([type])
    expect(shapeOf(matches).code).toBe(codeOf(type))
  }
})

test('a partial chart keeps its unknowns', () => {
  const matches = matchesOf(TI_NE)
  expect(matches).toHaveLength(16)
  const shape = shapeOf(matches)
  expect(shape.code).toBe('?? Ti/Ne C?/?(?)')
  expect(shape.corners.map((c) => c.label)).toEqual(['Ti', 'Ne', 'Fe', 'Si'])
  expect(shape.sides[0]).toEqual({ animal: 'C', rank: 0 })
  expect(shapeOf(matchesOf({ lead: 'Observer', observing: 'Oi' })).corners[0].label).toBe('Oi')
})

test('the summary carries the whole state and fits the entry contract', () => {
  const full = coinsOf(typeOf('FF Ti/Ne CP/S(B)'))
  const resolved = summaryOf(full)
  expect(resolved).toContain('FF Ti/Ne CP/S(B). Fully resolved: 1 of 512 types.')
  const partial = summaryOf({ lead: 'Decider', judgment: 'Thinking' })
  expect(partial).toContain('Chart: ?? T/O ??/?(?)')
  expect(partial).toContain('128 of 512 types are still possible')
  expect(partial).toContain('Coins selected (2): Lead = Decider; Decider letter = Thinking.')
  expect(partial).toContain('Coins still unknown (8)')
  expect(summaryOf({})).toContain('Coins still unknown (10)')
  expect(summaryOf({ observing: 'Oi', deciding: 'De' })).toContain('Only possible Animal orders: BP/C(S), BP/S(C), BS/C(P), BS/P(C).')
  const few = summaryOf({ ...full, sensory: undefined, de: undefined })
  expect(few).toContain('Possible types: FF Ti/Ne CP/S(B), FM Ti/Ne CP/S(B), MF Ti/Ne CP/S(B), MM Ti/Ne CP/S(B).')
  for (const summary of [resolved, partial, few, summaryOf({})]) expect(entryContext.parse({ kind: 'chart', summary }).kind).toBe('chart')
})

test('traits give one place for a type and a range for a partial chart', () => {
  const [energy, , perception] = requestedRows(axes, [{ label: 'One', matches: [typeOf('FF Fi/Si SC/B(P)')] }, { label: 'Any', matches: TYPES }])
  const [one, any] = energy.points
  expect(one.rightPole!.best).toBe(one.rightPole!.worst)
  expect(one.rightPole!.bins).toHaveLength(1)
  expect(one.leftPole!.best + one.rightPole!.best).toBe(513)
  expect([any.rightPole!.best, any.rightPole!.worst, any.rightPole!.total]).toEqual([1, 512, 512])
  expect(any.rightPole!.bins).toHaveLength(16)
  expect(perception.points[0].rightPole!.total).toBe(128)
})

test('Sleep can resolve before its functions, modalities and the rest of the stack', () => {
  const needs: Selection = { observing: 'Oi', deciding: 'Di' }
  const first = shapeOf(matchesOf(needs)).rows[0]
  expect(first.animals).toEqual(['S'])
  expect(first.fns.map(f => f.fn)).toEqual([undefined, undefined])
  expect(first.mods).toBeUndefined()

  const letters: Selection = { ...needs, perception: 'Intuition', judgment: 'Feeling' }
  const partial = shapeOf(matchesOf(letters)).rows
  expect(partial[0].fns.map(f => f.fn)).toEqual(['Ni', 'Fi'])
  expect(partial[0].mods).toBeUndefined()
  expect(partial.slice(1).every(row => row.animals.length > 1)).toBe(true)

  const complete = shapeOf(matchesOf(coinsOf(typeOf('FF Ni/Fi SC/B(P)')))).rows
  expect(complete.map(row => row.animals.join(''))).toEqual(['S', 'C', 'B', 'P'])
  expect(complete.map(row => row.mods)).toEqual(['MM', 'FM', 'MF', 'FF'])
  expect(complete[3].fns.map(f => f.fn)).toEqual(['Se', 'Te'])
})

test('all 512 checklist seeds resolve to the requested type and keep dependent switches editable', () => {
  for (const type of TYPES) {
    const seed = checklistSeed(codeOf(type))!
    expect(matchesOf(seed)).toEqual([type])
    expect(Object.keys(seed)).toHaveLength(9)
  }
  expect(matchesOf(checklistSeed('Ni/Te')!)).toHaveLength(16)
  expect(checklistSeed('Ni/Se')).toBeNull()
  expect(checklistSeed('Observer,Decider')).toBeNull()
  expect(checklistSeed('De,Oi,Play')).toMatchObject({deciding:'De', observing:'Oi', energy:'Play'})
})
