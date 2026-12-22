import { expect, test } from 'bun:test'
import type { CuratedHit } from './supermemory'
import { allowed, curatedHits, matcher, type Source } from './typing-search'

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

test('a Supermemory source is withheld whole when its body, title or any returned text names the subject', () => {
  const rules = {
    subject_name: 'Cal Newport',
    exclude_terms: [],
    exclude_kinds: [],
    exclude_source_ids: ['id'],
  }
  const pattern = matcher(rules)
  const row = (source_id: string, body = 'Clean'): Source => ({
    source_id,
    title: 'Class',
    kind: 'library',
    body,
  })
  const hit = (
    sourceId: string,
    text: string,
    type: CuratedHit['type'] = 'memory',
    title = 'Class',
  ): CuratedHit => ({
    id: text,
    type,
    text,
    similarity: 0.7,
    isInference: false,
    related: null,
    source: { collection: 'ops-curated-v1', sourceId, kind: 'library', title, section: 'Class 1' },
  })
  const found = [
    hit('body', 'Clean memory of a source whose transcript names the subject'),
    hit('text', 'Clean sibling returned before the naming chunk'),
    hit('text', 'A chunk about CAL\nNewport', 'chunk'),
    hit('title', 'Clean', 'memory', 'Cal Newport (1/2)'),
    hit('id', 'Clean'),
    hit('unknown', 'Not in Postgres'),
    hit('safe', 'California calendar'),
    hit('safe', 'Second', 'chunk'),
    hit('safe', 'Third'),
  ]
  const rows = [row('body', 'Then Cal Newport said'), row('text'), row('title'), row('id'), row('safe')]
  let filtered = 0
  const hits = curatedHits(found, rows, 2, (source) => {
    const ok = allowed(rules, pattern, source)
    if (!ok) filtered++
    return ok
  })
  expect(hits.map(({ type, sourceId, text }) => [type, sourceId, text])).toEqual([
    ['memory', 'safe', 'California calendar'],
    ['chunk', 'safe', 'Second'],
  ])
  expect(filtered).toBe(5)
})
