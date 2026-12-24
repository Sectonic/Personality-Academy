import { expect, test } from 'bun:test'

import { filtersOf } from './agent'
import { TYPES } from './coins'
import type { Condition } from './contracts'
import { codeOf } from './ops'
import { conditionsOf, meets, normalize, possible, termOf, upgraded, usesSocial, withoutSocial, wordsOf } from './people-filter'
import { pagination } from './server/people'
import { TRAIT_WORDS, searchInput } from './server/visual-tools'
import { history } from './transport'
import { TRAITS, typesFor } from './type-query'

const all = (...anyOf: string[]): Condition => ({ anyOf })
const none = (...anyOf: string[]): Condition => ({ anyOf, not: true })
const left = (...match: Condition[]) => TYPES.filter((t) => meets(match, t, null))
const saviors = (types: typeof TYPES) => [...new Set(types.map((t) => t.saviors.find((fn) => 'TF'.includes(fn[0]))))].sort()

test('every trait has a name of its own, and the assistant is told of each', () => {
  expect(new Set(TRAITS.map((t) => t.label.toLowerCase())).size).toBe(TRAITS.length)
  for (const { label, fits, social } of TRAITS) expect(termOf(label.toUpperCase())).toMatchObject({ label, ...(fits && { fits }), ...(social && { social }) })
  // The patterns, spelled out, are exactly the list.
  const functions = ['Ni', 'Ne', 'Si', 'Se', 'Ti', 'Te', 'Fi', 'Fe']
  const told = new Set(
    [...TRAIT_WORDS.matchAll(/“([^”]+)”/g)].flatMap(([, words]) =>
      words.includes('/') ? [words] : /\bTe\b/.test(words) ? functions.map((fn) => words.replace('Te', fn)) : words.startsWith('Oi ') ? ['Oi', 'Oe', 'Di', 'De'].map((n) => words.replace('Oi', n)) : /^(Double activated )?Blast( (first|second|third|last|Savior|Demon))?$/.test(words) ? ['Sleep', 'Consume', 'Blast', 'Play'].map((a) => words.replace('Blast', a)) : [words],
    ),
  )
  const plain = /Letters: ([^.]+)\. .*Modality: FF .*?, MM .*?, FM, MF/.exec(TRAIT_WORDS)![1].split(', ')
  for (const word of [...plain, 'FF', 'MM', 'FM', 'MF', 'Social Type 2', 'Social Type 3']) told.add(word)
  expect(TRAITS.filter((t) => t.slot !== 'mbti' && !told.has(t.label)).map((t) => t.label)).toEqual([])
  for (const word of told) expect([word, !!termOf(word)]).toEqual([word, true])
})

test('ruling out, alternatives and contradictions', () => {
  // Not a Te Savior leaves the other three. A Te Demon is only one of them.
  expect(saviors(left(none('Te Savior')))).toEqual(['Fe', 'Fi', 'Ti'])
  expect(saviors(left(all('Te Demon')))).toEqual(['Fi'])
  expect(left(all('INTJ', 'INFJ'))).toHaveLength(64)
  expect(left(all('NT'), none('Blast last')).every((t) => t.order[3] !== 'B')).toBe(true)
  // Two conditions are both needed. One with two traits takes either.
  expect(left(all('Jumper'), all('Glass lizard')).length).toBeLessThan(left(all('Jumper', 'Glass lizard')).length)
  expect(left(none('Jumper', 'Glass lizard'))).toEqual(left(none('Jumper'), none('Glass lizard')))
  const clash = [all('Sleep first'), all('Sleep last')]
  expect(left(...clash)).toEqual([])
  expect(possible(clash)).toBe(false)
  expect(possible([all('Blast last'), none('Blast last')])).toBe(false)
  expect(possible([all('NT'), none('Blast last')])).toBe(true)
})

test('part of a type code is a trait, read as it is written', () => {
  expect(left(all('FF Ni/Te BP/C(S)')).map(codeOf)).toEqual(['FF Ni/Te BP/C(S)'])
  expect(left(all('ff ni/te bpcs #4')).map(codeOf)).toEqual(['FF Ni/Te BP/C(S)'])
  // In parentheses an Animal is the last one. Two letters are the first two, in order.
  expect(termOf('(S)')!.label).toBe('Sleep last')
  expect([...new Set(left(all('SB')).map((t) => t.order.slice(0, 2)))]).toEqual(['SB'])
  expect([...new Set(left(all('Sleep and Blast')).map((t) => t.order.slice(0, 2)))].sort()).toEqual(['BS', 'SB'])
  expect(left(all('MF CP')).every((t) => t.mod === 'MF' && t.order.startsWith('CP'))).toBe(true)
  // No type has these, or they say nothing definite.
  for (const text of ['FF Ni/Si', 'SC/S', 'Ni', 'Oi', '', '#4', 'boss', '(X)']) expect([text, termOf(text)]).toEqual([text, undefined])
})

test('a trait is spelled one way in the end, and one that is not real is named', () => {
  expect(normalize([{ anyOf: ['intj', ' INTJ ', 'infj'] }, { anyOf: ['blast  LAST'], not: true }, { anyOf: ['(b)'], not: false }])).toEqual({
    match: [{ anyOf: ['INTJ', 'INFJ'] }, { anyOf: ['Blast last'], not: true }, { anyOf: ['Blast last'] }],
  })
  expect(normalize([{ anyOf: ['NT', 'wise'] }])).toEqual({ unknown: ['wise'] })
})

test('a Social Type nobody recorded is neither one nor not one', () => {
  const [type] = TYPES
  expect([null, 2, 4].map((social) => meets([all('Social Type 2', 'Social Type 3')], type, social))).toEqual([false, true, false])
  expect([null, 2, 4].map((social) => meets([none('Social Type 4')], type, social))).toEqual([false, true, false])
  const mixed = [all('NT'), all('Social Type 2')]
  expect(usesSocial(mixed)).toBe(true)
  expect(withoutSocial(mixed)).toEqual([all('NT')])
})

test('the bar and the assistant find the same types', () => {
  for (const ids of [['NT', '!last_B'], ['INTJ', 'INFJ', '!MM'], ['!savior_Te'], ['first_S', 'last_S'], ['last_B', '!last_B'], ['lead_Ni', 'second_Te', 'last_S']]) {
    const wishes = ids.map((id) => ({ id: id.replace('!', ''), not: id[0] === '!' }))
    expect(left(...conditionsOf(wishes))).toEqual(typesFor(wishes))
  }
  expect(conditionsOf([{ id: 'INTJ', not: false }, { id: 'INFJ', not: false }, { id: 'last_B', not: true }])).toEqual([all('INTJ', 'INFJ'), none('Blast last')])
})

test('the tool and the paging behind Show more take the same filters', () => {
  const match = [all('NT'), none('Blast last')]
  expect(searchInput.parse({ match, display: false })).toEqual({ match, display: false })
  // The fields it had before are refused, not quietly dropped.
  expect(searchInput.safeParse({ first: 'Ni', lastAnimal: 'B' }).success).toBe(false)
  expect(pagination.safeParse({ query: { match }, offset: 12 }).success).toBe(true)
  expect(pagination.safeParse({ query: { match: [all('wise')] } }).success).toBe(false)
  // A search saved in an old chat still pages with the fields it was saved with.
  expect(pagination.safeParse({ query: { mod: 'FF', first: 'Ni', second: 'Te', animals: 'BPCS', social: 2 }, offset: 4 }).success).toBe(true)
})

test('a search from an old chat is told to the assistant in the form it can repeat', () => {
  expect(upgraded({ name: 'jo', mod: 'FF', coins: ['Observer', 'Oi', 'N'], first: 'Ni', second: 'Te', animals: 'BPCS', social: 2 })).toEqual({
    name: 'jo',
    match: ['FF', 'Observer lead', 'Oi Savior', 'Intuition', 'Ni/Te', 'BP/C(S)', 'Social Type 2'].map((label) => all(label)),
  })
  expect(upgraded({ family: 'NT', animals: 'S', lastAnimal: 'B', savior: 'Te' })).toEqual({ match: ['NT', 'Te Savior', 'Sleep first', 'Blast last'].map((label) => all(label)) })
  expect(upgraded({ match: [none('Te Savior')] })).toEqual({ match: [none('Te Savior')] })
  const page = { query: { first: 'Ni' as const, lastAnimal: 'B' as const }, total: 3, people: [], next: null }
  const sent = history({
    id: crypto.randomUUID(), title: '', busy: false, pinned: false,
    messages: [
      { id: '1', seq: 1, role: 'user', text: 'Ni leads, Blast last', queued: false },
      { id: '2', seq: 2, role: 'bot', text: 'Here', status: 'done', visual: { kind: 'results', page } },
      { id: '3', seq: 3, role: 'user', text: 'And NT', queued: false },
    ],
  })
  const { query } = JSON.parse(sent.messages[1].content.split('\nDisplayed: ')[1])
  expect(searchInput.parse(query)).toEqual({ match: [all('Ni lead'), all('Blast last')] })
})

test('the line over the cards says every condition, and old ones read as they did', () => {
  expect(wordsOf([all('INTJ', 'INFJ'), none('Blast last')])).toBe('INTJ or INFJ · not Blast last')
  expect(filtersOf({ match: [none('Te Savior')] })).toBe('not Te Savior')
  expect(filtersOf({ name: 'will', match: [all('Blast last')] })).toBe('“will” · Blast last')
  expect(filtersOf({ mod: 'FF', first: 'Ni', second: 'Te', animals: 'BP', social: 2 })).toBe('FF Ni/Te BP · Social Type 2')
})
