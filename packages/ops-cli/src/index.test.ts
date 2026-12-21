import { expect, test } from 'bun:test'
import { parse } from './index'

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
