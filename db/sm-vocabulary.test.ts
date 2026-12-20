import { test, expect } from 'bun:test'
import { vocabulary } from './sm-vocabulary'
test('only relevant OPS guidance and whole definitions fit the document limit', () => {
  const terms = Array.from({ length: 100 }, (_, i) => ({
    title: 'Term ' + i,
    definition: 'Function definition number ' + i + '.',
  }))
  const guide = vocabulary('Term 99', 'Glass Lizard ' + terms.map((t) => t.title).join(' '), terms)
  expect(guide.length).toBeLessThanOrEqual(1500)
  expect(guide).toContain('fourth Function')
  expect(guide).toContain('Function definition number 99.')
  expect(guide.endsWith('.')).toBe(true)
  expect(guide).not.toContain('512')
  expect(vocabulary('The 512 Types', '', terms)).toContain('4 Letters × I/E = 8 Functions')
  expect(vocabulary('Other', 'interplay', terms)).not.toContain('Play (P)')
})
