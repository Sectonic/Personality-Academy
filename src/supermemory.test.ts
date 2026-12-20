import { test, expect } from 'bun:test'
import { recallOps, theoryTerms } from './server/supermemory'
import { requestedView } from './server/guidance'

test('automatic retrieval sends topic terms without a user anecdote', () => {
  expect(theoryTerms('My colleague Sam says that I am a glass lizard. What is double activation?')).toBe(
    'glass lizard double activation',
  )
  expect(theoryTerms('What is 18% of 250?')).toBe('')
  expect(theoryTerms('Please suggest a sleep schedule')).toBe('')
  expect(requestedView('How many types are there in OPS without Social Types?')).toBeUndefined()
  expect(requestedView('How many types in the OPS directory have zero people?')).toBe('analytics')
})
test('PA requests only curated passages in its fixed namespace and discards unsourced and inferred claims', async () => {
  const prev = process.env.PA_SUPERMEMORY_READ_KEY
  process.env.PA_SUPERMEMORY_READ_KEY = 'fixture'
  const original = globalThis.fetch
  const calls: { url: string; method: string; body: unknown }[] = []
  const metadata = {
    collection: 'ops-curated-v1',
    kind: 'ebook',
    sourceId: 'ebook:Introduction',
    title: 'Introduction',
    section: 'Chapter 1',
  }
  globalThis.fetch = (async (url, init) => {
    calls.push({ url: String(url), method: String(init?.method), body: JSON.parse(String(init?.body)) })
    return Response.json({
      results: [
        { memory: 'A guess', isInference: true, metadata },
        { memory: 'A generated summary', metadata },
        { chunk: 'Pilot', metadata: { ...metadata, collection: undefined } },
        { chunk: 'No source', metadata: {} },
        { chunk: 'From the chapter', metadata },
        { chunk: 'Duplicated chapter', metadata },
      ],
    })
  }) as typeof fetch
  try {
    const results = await recallOps('test')
    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe('https://api.supermemory.ai/ns/sujal-personality-academy-v2/search')
    expect(calls[0].method).toBe('POST')
    expect(calls[0].body).toMatchObject({
      query: 'test',
      searchMode: 'chunks',
      filter: { field: 'collection', operator: 'eq', value: 'ops-curated-v1' },
    })
    expect(results.map((r) => r.excerpt)).toEqual(['From the chapter'])
  } finally {
    globalThis.fetch = original
    if (prev === undefined) delete process.env.PA_SUPERMEMORY_READ_KEY
    else process.env.PA_SUPERMEMORY_READ_KEY = prev
  }
})
