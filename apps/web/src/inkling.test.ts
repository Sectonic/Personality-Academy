import { filters } from './server/people'
import { test, expect } from 'bun:test'
import { citationStream } from './server/citations'
import { openQuery } from './server/research'
import { costMeter } from './server/guards'
import { toolSchemas } from './server/inkling'
import { knowledgeInput } from './server/catalog'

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

test('OPS display notation and compact Animal filters are equivalent', () => {
  for (const value of ['BP/C(S)', 'BPCS', 'bp/c(s)', 'BPC(S)'])
    expect(filters.parse({ animals: value })).toEqual({ animals: 'BPCS' })
  expect(filters.parse({ animals: 'BP/C' })).toEqual({ animals: 'BPC' })
  expect(filters.safeParse({ animals: 'BP/X(S)' }).success).toBe(false)
})
