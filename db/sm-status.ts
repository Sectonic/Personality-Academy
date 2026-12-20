import { sample } from './sm-pilot'
// Compare stable IDs and sequence numbers, even if uploads are still in flight.
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { endpoint } from '../src/server/supermemory'
const key = process.env.PA_SUPERMEMORY_READ_KEY
if (!key) throw Error('Missing read credential')
const plan: { id: string; kind: string; section: string; title: string }[] = JSON.parse(
  await readFile('.review.local/sm-plan.json', 'utf8'),
)
const pilot = process.argv[2] === '--pilot'
const selected = plan.filter((x) => !pilot || sample.has(x.title))
const sha = (value: string) => createHash('sha256').update(value).digest('hex')
const counts = Object.fromEntries(
  ['ebook', 'glossary', 'library'].map((kind) => [
    kind,
    { planned: selected.filter((x) => x.kind === kind).length, accepted: 0, indexed: 0, memoryReady: 0, failed: 0 },
  ]),
)
const seen = new Set<number>()
let cursor = ''
let last = 0
do {
  const result = await fetch(
    endpoint +
      '/list/documents?limit=100&sort=createdAt&order=asc' +
      (cursor ? '&cursor=' + encodeURIComponent(cursor) : ''),
    {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      redirect: 'error',
      body: '{}',
    },
  )
  if (!result.ok) throw Error('Namespace inventory HTTP ' + result.status)
  const data = await result.json()
  for (const row of data.documents) {
    const n = row.metadata?.sequence
    const expected = plan[n - 1]
    if (
      !expected ||
      (pilot && !sample.has(expected.title)) ||
      row.id !== 'pa-' + expected.kind + '-' + sha(expected.id).slice(0, 32) ||
      row.metadata.sourceId !== expected.id ||
      row.metadata.section !== expected.section
    )
      throw Error('Unrecognized document at ' + n)
    if (seen.has(n)) throw Error('Duplicate document ' + n)
    seen.add(n)
    const c = counts[expected.kind]
    c.accepted++
    if (row.system.status === 'done') c.indexed++
    if (row.system.status === 'failed') c.failed++
    if (row.system.dreamingStatus === 'done') c.memoryReady++
    last = Math.max(last, n)
  }
  cursor = data.pagination.nextCursor
} while (cursor)
console.table(counts)
console.log('Total', seen.size, 'of', selected.length, 'through', plan[last - 1]?.section)
if ((pilot ? seen.size !== sample.size : last !== seen.size) || Object.values(counts).some((c) => c.failed))
  throw Error('Missing or failed document')
