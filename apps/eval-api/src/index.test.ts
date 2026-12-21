import { expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { defaultPath, jargon, matcher, openCorpus } from './corpus'
import { serve } from './index'

test('literal word and phrase boundaries, slug components and OPS syntax', () => {
  const match = matcher({ subjectSlug: 'cal-newport', excludeTerms: ['a.b', 'two words'] })!
  expect(match.test('California axb')).toBe(false)
  for (const value of ['CAL!', 'Newport', 'A.b', 'two\nWORDS']) expect(match.test(value)).toBe(true)
  expect(jargon('M-De social type #2 BP/C(S)')).toBe('masculine de socialtype2 social stackbpcs')
})

const real = test.skipIf(!process.env.OPS_SQLITE_PATH && !existsSync(defaultPath))
const ids = ['library:64c23c1f-44ec-472d-b5c1-fa2186f501f4', 'library:af14c4d4-7773-440b-bc64-966cefd65e34']
const subject = 'Cal Newport'

real(
  'HTTP session isolation, complete source filtering and admin telemetry',
  async () => {
    const corpus = openCorpus(undefined, async () => undefined)
    const server = serve(corpus, 0, 'admin')
    const request = (path: string, token: string, args?: unknown) =>
      fetch(new URL(path, server.url), {
        method: args ? 'POST' : 'GET',
        headers: { authorization: 'Bearer ' + token },
        body: JSON.stringify(args),
      })
    const create = async (args: object) =>
      (await (await request('/sessions', 'admin', args)).json()) as { token: string; sessionId: string }
    try {
      expect((await request('/sessions', 'wrong', {})).status).toBe(401)
      expect((await request('/v1/search', 'wrong', {})).status).toBe(401)
      const free = await create({})
      const held = await create({ excludeTerms: [subject] })
      for (const source_id of ids) {
        const open = await request('/v1/passage', free.token, { source_id, start: 1, end: 2 })
        const result = (await open.json()) as { title: string; lines: string[] }
        expect(result.title.includes(subject)).toBe(true)
        expect(result.lines.length).toBe(2)
        const closed = await request('/v1/passage', held.token, { source_id })
        expect(closed.status).toBe(404)
        expect(await closed.text()).toBe('{"error":"Not found"}')
      }
      const unfiltered = await request('/v1/search', free.token, { query: subject, kind: 'library' })
      const results = (await unfiltered.json()) as {
        hits: { source_id: string; title: string; snippet: string }[]
      }
      const bodyOnly = results.hits.find(
        (h) => !/cal newport/i.test(h.title) && /cal newport/i.test(h.snippet),
      )
      expect(Boolean(bodyOnly)).toBe(true)
      const scoped = await create({ subjectSlug: 'cal-newport' })
      for (const source_id of [...ids, bodyOnly!.source_id]) {
        expect((await request('/v1/passage', scoped.token, { source_id, start: 1, end: 1 })).status).toBe(404)
      }
      for (const session of [free, held]) {
        const result = await request('/v1/search', session.token, { query: subject })
        const raw = await result.text()
        expect(JSON.parse(raw).mode).toBe('fts')
        expect(/cal\s+newport/i.test(raw)).toBe(session === free)
        expect(ids.some((id) => raw.includes(id))).toBe(session === free)
      }
      expect((await request('/v1/glossary', held.token, { term: subject })).status).toBe(404)
      const glossary = await request('/v1/glossary', free.token, { term: 'Play', limit: 1 })
      const entry = (
        (await glossary.json()) as {
          hits: { kind: string; title: string; snippet: string; source_id: string }[]
        }
      ).hits[0]
      expect(entry.kind).toBe('glossary')
      expect(entry.title.toLowerCase()).toBe('play')
      expect(entry.snippet.length).toBeGreaterThan(10)
      for (const rules of [
        { excludeKinds: ['glossary'] },
        { excludeSourceIds: [entry.source_id] },
        { excludeTerms: ['Play'] },
      ]) {
        const { token } = await create(rules)
        const response = await request('/v1/glossary', token, { term: 'Play' })
        expect(response.status).toBe(404)
        expect(await response.text()).toBe('{"error":"Not found"}')
        expect((await request('/v1/passage', token, { source_id: entry.source_id })).status).toBe(404)
      }
      expect((await request('/v1/search', held.token, { query: '!!!' })).status).toBe(400)
      const url = '/sessions/' + held.sessionId + '/logs'
      expect((await request(url, held.token)).status).toBe(401)
      const { logs } = (await (await request(url, 'admin')).json()) as {
        logs: { filtered: number; blocked: number; mode: string; latencyMs: number }[]
      }
      expect(logs.map((l) => l.mode)).toEqual(['passage', 'passage', 'fts', 'glossary', 'invalid'])
      expect(logs.map((l) => l.blocked)).toEqual([1, 1, 0, 1, 1])
      expect(logs.slice(0, 3).every((l) => l.filtered > 0)).toBe(true)
      expect(logs.every((l) => l.latencyMs >= 0)).toBe(true)
    } finally {
      server.stop(true)
      corpus.close()
    }
  },
  30000,
)

real('embedding failure falls back to BM25 and kind filtering', async () => {
  const corpus = openCorpus(undefined, async () => {
    throw Error('offline')
  })
  try {
    const result = await corpus.session({}).search('Blast', 3, 'glossary')
    expect(result.mode).toBe('fts')
    expect(result.hits.length).toBe(3)
    expect(result.hits.every((hit) => hit.kind === 'glossary')).toBe(true)
  } finally {
    corpus.close()
  }
})

test.skipIf(process.env.OPS_TEST_AZURE !== '1')(
  'live Azure hybrid search and exclusions',
  async () => {
    const corpus = openCorpus()
    const server = serve(corpus, 0)
    try {
      for (const excludeTerms of [[], [subject]]) {
        const res = await fetch(new URL('/sessions', server.url), {
          method: 'POST',
          body: JSON.stringify({ excludeTerms }),
        })
        const { token } = (await res.json()) as { token: string }
        const response = await fetch(new URL('/v1/search', server.url), {
          method: 'POST',
          headers: { authorization: 'Bearer ' + token },
          body: JSON.stringify({ query: subject }),
        })
        const raw = await response.text()
        expect(JSON.parse(raw).mode).toBe('hybrid')
        expect(/cal\s+newport/i.test(raw)).toBe(!excludeTerms.length)
      }
    } finally {
      server.stop(true)
      corpus.close()
    }
  },
  30000,
)
