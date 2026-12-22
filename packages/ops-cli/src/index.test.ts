import { expect, test } from 'bun:test'
import { format, parse } from './index'

test('command arguments stay structured', () => {
  expect(parse(['search', 'social', 'type', '--kind', 'ebook', '--limit', '3', '--json']).body).toEqual({
    query: 'social type',
    kind: 'ebook',
    limit: 3,
  })
  expect(() => parse(['glossary', 'play', '--limit', '-1'])).toThrow()
  expect(() => parse(['passage', 'id', '--kind', 'library'])).toThrow()
})

test('passage uses the typing API fields', () => {
  expect(parse(['passage', 'abc', '--start', '2']).body).toEqual({ sourceId: 'abc', start: 2 })
})

test('the search backend comes from the flag, then the environment default', () => {
  expect(parse(['search', 'play']).body).toEqual({ query: 'play' })
  expect(parse(['search', 'play', '--backend', 'supermemory']).body.backend).toBe('supermemory')
  expect(parse(['search', 'play'], 'supermemory').body.backend).toBe('supermemory')
  expect(parse(['search', 'play', '--backend', 'postgres'], 'supermemory').body.backend).toBe('postgres')
  expect(parse(['glossary', 'play'], 'supermemory').body).toEqual({ term: 'play' })
  expect(parse(['search', 'play'], '').body).toEqual({ query: 'play' })
  expect(() => parse(['search', 'play'], 'other')).toThrow()
  expect(() => parse(['search', 'play', '--backend='])).toThrow()
  expect(() => parse(['glossary', 'play', '--backend', 'supermemory'])).toThrow()
})

test('Supermemory hits print their type, source and text', () => {
  expect(format({ title: 'Play', sourceId: 'glossary:Play', type: 'memory', text: 'Notes' })).toBe(
    'Play [glossary:Play] (memory)\nNotes',
  )
})
