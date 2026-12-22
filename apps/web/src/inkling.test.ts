import { filters } from './server/people'
import { test, expect } from 'bun:test'
import { citationStream } from './server/citations'
import { fromMemory, requestedView, sourceRequest, textOnly } from './server/guidance'
import { codeSubjects, explicitFilters, typeSearch } from './server/views'
import { openQuery } from './server/research'
import { costMeter } from './server/guards'
import { toolSchemas } from './server/inkling'
import { knowledgeInput } from './server/catalog'

test('source and view decisions are scoped to OPS', () => {
  expect(requestedView('Show me INTJs')).toBe('searchPeople')
  expect(requestedView('What is the distribution of animals in Africa?')).toBeUndefined()
  expect(requestedView('Compare Python and JavaScript side by side')).toBeUndefined()
  expect(requestedView('Compare him with Keanu Reeves side by side.', true)).toBe('showTypes')
  expect(requestedView('What percentage is that?', true)).toBeUndefined()
  expect(sourceRequest('Check the OPS glossary for De')).toBe('glossary')
  expect(sourceRequest('Use the OPS e-book')).toBe('ebook')
  expect(sourceRequest('Compare the OPS glossary and e-book')).toBeUndefined()
  expect(sourceRequest('Check our biology glossary')).toBeUndefined()
  for (const q of ['From memory, show me INTJs', 'No tools please', 'Do not search', 'without looking this up'])
    expect(fromMemory(q)).toBe(true)
})
test('direct filters keep the original pair and explicit refinements', () => {
  const query = explicitFilters('Show me INTJs')
  expect(query).toEqual({ first: 'Ni', second: 'Te' })
  const previous = 'Here\nDisplayed: ' + JSON.stringify([{ query }])
  expect(explicitFilters('Only the MM ones with Sleep last.', previous)).toEqual({
    ...query,
    mod: 'MM',
    lastAnimal: 'S',
  })
  expect(explicitFilters('Only the MM ones with Sleep last and Social 4', previous)).toBeUndefined()
  expect(codeSubjects('Compare MF Ti/Ne CP/S(B) and FF Ti/Se CS/P(B) side by side.')).toEqual([
    'MF Ti/Ne CP/S(B)',
    'FF Ti/Se CS/P(B)',
  ])
})
test('streaming citations cannot link to invented destinations', () => {
  const c = citationStream('https://example.org/img.jpg', () => [{ url: 'https://source.test/a' }])
  expect(c.push('Paris [W')).toBe('Paris ')
  expect(c.push('1] [W9] https:/')).toBe('[W1](<https://source.test/a>)  ')
  expect(c.push('/fake.test ![alt](https://example.org/img.jpg)', true)).toBe(
    '[unverified link omitted] ![alt](https://example.org/img.jpg)',
  )
  expect(openQuery('site:example.org latest standings', 'look it up')).toBe('latest standings')
  expect(openQuery('site:example.org news', 'use example.org')).toBe('site:example.org news')
})
test('knowledge search accepts only a query and an optional collection', () => {
  expect(sourceRequest('Find an OPS class transcript')).toBe('library')
  expect(knowledgeInput.safeParse({ query: 'DA', source: 'glossary' }).success).toBe(true)
  expect(knowledgeInput.safeParse({ query: 'DA', source_id: 'ebook:Introduction' }).success).toBe(false)
})
test('provider schema projection leaves field names and server validation intact', () => {
  expect(
    toolSchemas([{ parameters: { properties: { name: { type: 'string', maxLength: 10 } }, required: ['name'] } }]),
  ).toEqual([{ parameters: { properties: { name: { type: 'string' } }, required: ['name'] } }])
  const meter = costMeter()
  meter.inkling({ inputTokens: 1000, outputTokens: 100 })
  expect(meter.charge(true)).toBe(400)
})

test('type twins retain the complete user-stated code across unrelated turns', () => {
  const history = [
    { role: 'user', content: 'my type is ff ni/te bp/c(s) roast me.' },
    { role: 'assistant', content: 'A different example is MM Ti/Ne CP/S(B).' },
    { role: 'user', content: 'try again' },
    { role: 'assistant', content: 'Another answer.' },
    { role: 'user', content: 'hmmm okay so who are some of my type twins' },
  ]
  const query = { first: 'Ni', second: 'Te', animals: 'BPCS', mod: 'FF' } as const
  expect(typeSearch(history)).toEqual(query)
  expect(typeSearch(history.slice(1))).toBeUndefined()
  expect(typeSearch([{ role: 'user', content: 'Who else is FF Ni/Te BP/C(S) #2?' }])).toEqual({ ...query, social: 2 })
  const previous = 'Here\nDisplayed: ' + JSON.stringify([{ query: { first: 'Ni', second: 'Te', animals: 'BPCS' } }])
  expect(explicitFilters('only FF', previous)).toEqual(query)
  expect(explicitFilters('no i was searching specifically for ff', previous)).toEqual(query)
  for (const mod of ['MM', 'FF', 'MF', 'FM'] as const)
    expect(explicitFilters('show me ' + mod + ' people')).toEqual({ mod })
})

test('OPS display notation and compact Animal filters are equivalent', () => {
  for (const value of ['BP/C(S)', 'BPCS', 'bp/c(s)', 'BPC(S)'])
    expect(filters.parse({ animals: value })).toEqual({ animals: 'BPCS' })
  expect(filters.parse({ animals: 'BP/C' })).toEqual({ animals: 'BPC' })
  expect(filters.safeParse({ animals: 'BP/X(S)' }).success).toBe(false)
})

test('a bare code after a twin request includes modality and never inherits an assistant-suggested Social Type', () => {
  const history = [
    { role: 'user', content: 'who are my type twins' },
    { role: 'assistant', content: 'Please include Social Type #3.' },
  ]
  const query = { mod: 'FF', first: 'Ni', second: 'Te', animals: 'BPCS' } as const
  expect(typeSearch([...history, { role: 'user', content: 'ff ni/te bp/c(s)' }])).toEqual(query)
  expect(typeSearch([...history, { role: 'user', content: 'ff ni/te bp/c(s) #3' }])).toEqual({ ...query, social: 3 })
  expect(typeSearch([{ role: 'user', content: 'ff ni/te bp/c(s)' }])).toBeUndefined()
})

test('Animal order illustrations can be written directly without forcing a data lookup', () => {
  expect(requestedView('Show the extroversion spectrum for PBCS')).toBeUndefined()
  expect(requestedView('Show me all Animal stacks from introverted to extroverted')).toBeUndefined()
  expect(requestedView('Show the extroversion spectrum for FF Ni/Te BPCS')).toBe('spectrum')
  expect(requestedView('Show the distribution of OPS Animal stacks')).toBe('analytics')
})

test('conceptual stack and charge questions do not force directory or spectrum tools', () => {
  expect(requestedView('List the 4-Function stack for an Ni/Ti INFJ Jumper')).toBeUndefined()
  expect(requestedView('For FF Ni/Ti SC/B(P), list the function stack in order and mark Saviors vs Demons.')).toBeUndefined()
  expect(requestedView('What does introverted vs extroverted charge mean for a Function, separate from Animal introversion?')).toBeUndefined()
  expect(typeSearch([{ role: 'user', content: 'For FF Ni/Ti SC/B(P), list the function stack in order and mark Saviors vs Demons.' }])).toBeUndefined()
})

test('text-only questions can still look up facts without a gallery', () => {
  expect(textOnly('Show me INTJs, no cards or images. Just tell me how many.')).toBe(true)
  expect(textOnly('Only the count please')).toBe(true)
  expect(textOnly('Show the type diagram without cards')).toBe(false)
  expect(textOnly('Show both axes with no text')).toBe(false)
  expect(textOnly('Show me a chart of types with no people')).toBe(false)
})
