import { expect, test } from 'bun:test'
import { existsSync } from 'node:fs'
import { defaultPath, openCorpus } from '../../../apps/eval-api/src/corpus'
import { serve } from '../../../apps/eval-api/src/index'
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

test.skipIf(!process.env.OPS_SQLITE_PATH && !existsSync(defaultPath))(
  'CLI reads through loopback HTTP using only session credentials',
  async () => {
    const live = process.env.OPS_TEST_AZURE === '1'
    const corpus = live ? openCorpus() : openCorpus(undefined, async () => undefined)
    const server = serve(corpus, 0)
    try {
      const response = await fetch(new URL('/sessions', server.url), { method: 'POST', body: '{}' })
      const { token } = (await response.json()) as { token: string }
      async function run(...args: string[]) {
        const child = Bun.spawn([process.execPath, import.meta.dir + '/index.ts', ...args], {
          env: { OPS_API_URL: server.url.href, OPS_SESSION_TOKEN: token, OPS_SQLITE_PATH: '/nonexistent' },
          stdout: 'pipe',
          stderr: 'pipe',
        })
        const output = await new Response(child.stdout).text()
        expect(await child.exited).toBe(0)
        return output
      }
      const result = JSON.parse(
        await run('search', 'Cal Newport', '--kind', 'library', '--limit', '1', '--json'),
      )
      expect(result.mode).toBe(live ? 'hybrid' : 'fts')
      expect(result.hits.length).toBe(1)
      expect(/cal newport/i.test(result.hits[0].title + ' ' + result.hits[0].snippet)).toBe(true)
      const entry = JSON.parse(await run('glossary', 'Play', '--limit', '1', '--json')).hits[0]
      expect(entry.kind).toBe('glossary')
      const passage = await run('passage', entry.source_id, '--start', '1', '--end', '4')
      expect(passage.includes('lines 1–')).toBe(true)
      expect(passage.slice(0, -1).split('\n').slice(1).join(' ').slice(0, 750) === entry.snippet).toBe(true)
    } finally {
      server.stop(true)
      corpus.close()
    }
  },
  20000,
)
