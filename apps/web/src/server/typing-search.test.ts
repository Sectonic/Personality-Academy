import { expect, test } from 'bun:test'
import { allowed, matcher } from './typing-search'

test('exclusions match literal phrases across lines without excluding individual words', () => {
  const rules = {
    subject_name: 'Cal Newport',
    exclude_terms: ['A.b', 'two words'],
    exclude_kinds: [],
    exclude_source_ids: [],
  }
  const pattern = matcher(rules)!
  for (const value of ['CAL\nNewport!', 'A.b', 'two   WORDS']) expect(pattern.test(value)).toBe(true)
  for (const value of ['cal', 'Newport', 'California', 'calendar', 'axb', 'Cal Newporter'])
    expect(pattern.test(value)).toBe(false)
  const source = { title: 'Calendar', source_id: 'abc', kind: 'library', body: 'California' }
  expect(allowed(rules, pattern, source)).toBe(true)
  expect(allowed(rules, pattern, { ...source, body: 'Elsewhere\nCal Newport' })).toBe(false)
  expect(allowed(rules, pattern, { ...source, title: 'Cal Newport' })).toBe(false)
})
