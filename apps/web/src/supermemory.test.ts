import { test, expect } from 'bun:test'
import { conversationQuery, recallOps, recallWindow } from './server/supermemory'
import { requestedView } from './server/guidance'

test('automatic retrieval uses conversational context without a vocabulary gate or UI payload', () => {
  const query = conversationQuery([
    { role: 'user', content: 'Earlier unrelated question' },
    { role: 'user', content: 'Why do I keep collecting details?' },
    { role: 'assistant', content: 'It could be a way to avoid committing.\nDisplayed: private payload' },
    { role: 'user', content: 'How would I check that? me@example.com' },
  ])
  expect(query).toContain('collecting details')
  expect(query).toContain('avoid committing')
  expect(query).toContain('How would I check that?')
  expect(query).not.toMatch(/Earlier unrelated|private payload|example.com/)
  expect(requestedView('How many types are there in OPS without Social Types?')).toBeUndefined()
  expect(requestedView('How many types in the OPS directory have zero people?')).toBe('analytics')
})

test('connected recall and tool lookups share a five-result cap per search and a rolling exclusion set', async () => {
  const prev = process.env.PA_SUPERMEMORY_READ_KEY
  process.env.PA_SUPERMEMORY_READ_KEY = 'fixture'
  const original = globalThis.fetch
  const metadata = {
    collection: 'ops-curated-v1',
    kind: 'ebook',
    sourceId: 'ebook:Introduction',
    title: 'Introduction',
    section: 'Chapter 1',
  }
  const calls: unknown[] = []
  globalThis.fetch = (async (url, init) => {
    calls.push([String(url), init?.method, JSON.parse(String(init?.body))])
    return Response.json({
      results: [
        { id: 'old', memory: 'Deprecated', isLatest: false, metadata },
        { id: 'pilot', chunk: 'Pilot', metadata: {} },
        {
          id: 'first',
          memory: 'One',
          metadata,
          included: {
            related: { parents: [], children: [{ id: 'next' }], siblings: [{ id: 'unranked', memory: 'Unrelated' }] },
          },
        },
        { id: 'same', memory: ' ONE ', metadata },
        { id: 'second', chunk: 'Passage', metadata },
        { id: 'next', memory: 'Hypothesis', isInference: true, metadata },
        ...Array.from({ length: 9 }, (_, i) => ({ id: 'more' + i, memory: 'Note ' + i, metadata })),
      ],
    })
  }) as typeof fetch
  try {
    const window = recallWindow()
    const hits = await recallOps('test', undefined, undefined, window, true)
    expect(calls[0]).toMatchObject([
      'https://api.supermemory.ai/ns/sujal-personality-academy-v2/search',
      'POST',
      {
        query: 'test',
        searchMode: 'hybrid',
        rewriteQuery: true,
        include: { related: true, documents: true },
        filter: { field: 'collection', operator: 'eq', value: 'ops-curated-v1' },
      },
    ])
    expect(hits.map((h) => h.excerpt)).toEqual(['One', 'Hypothesis', 'Passage', 'Note 0', 'Note 1'])
    expect(hits[1].form).toBe('inference')
    const next = await recallOps('another', undefined, undefined, window)
    expect(next.map((h) => h.excerpt)).toEqual(['Note 2', 'Note 3', 'Note 4', 'Note 5', 'Note 6'])
    const restored = recallWindow(window.used)
    expect((await recallOps('again', undefined, undefined, restored)).map((h) => h.excerpt)).toEqual([
      'Note 7',
      'Note 8',
    ])
  } finally {
    globalThis.fetch = original
    if (prev === undefined) delete process.env.PA_SUPERMEMORY_READ_KEY
    else process.env.PA_SUPERMEMORY_READ_KEY = prev
  }
})
