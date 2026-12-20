// Read only the ordering metadata. Document contents come from the approved
// Postgres corpus, never the full archive or the training examples.
import { db } from '../src/server/db'
import { writeFile } from 'node:fs/promises'
import { z } from 'zod'

const [bookPath, catalogPath] = process.argv.slice(2)
if (!bookPath || !catalogPath) throw Error('Provide ebook.jsonl and ops_library/catalog.json')
const book = (await Bun.file(bookPath).text())
  .trim()
  .split('\n')
  .map((line) => 'ebook:' + JSON.parse(line).id)
const catalog = z
  .array(z.object({ id: z.string(), tags: z.array(z.string()), title: z.string(), created_date: z.string() }))
  .parse(await Bun.file(catalogPath).json())
const byId = new Map(catalog.map((r) => ['library:' + r.id, r]))
const sql = db()
const rows = await sql<{ id: string; kind: string; title: string }[]>`select id,kind,title from ops_source order by id`
await sql.end()
const plan = rows.map(({ id, kind, title }) => {
  if (kind === 'ebook') {
    const chapter = book.indexOf(id) + 1
    if (!chapter) throw Error('Unknown chapter ' + id)
    return { id, kind, title, section: 'Chapter ' + chapter, order: chapter }
  }
  if (kind === 'glossary') return { id, kind, title, section: 'Glossary', order: 0 }
  const row = byId.get(id)
  if (!row) throw Error('Missing catalog ID ' + id)
  const tag = row.tags[0]
  const match = tag?.match(/^(Class|Q&A)\s*(\d+)(?:\.(\d+))?/i)
  const part = Number(row.title.match(/\((\d+)\/\d+\)/)?.[1] || 0)
  if (match)
    return {
      id,
      kind,
      title,
      section: tag,
      order: Number(match[2]) * 100000 + (match[1] === 'Class' ? 0 : 50000) + Number(match[3] || 0) * 100 + part,
    }
  if (tag === 'Shan Typing') return { id, kind, title, section: tag, order: Date.parse(row.created_date) }
  const live = row.title.match(/Live Show:.*\|\s*(\d+)/i)
  if (live) return { id, kind, title, section: 'Live Show', order: 100000000 + Number(live[1]) }
  throw Error('Unrecognized class ' + id)
})
const phases = ['ebook', 'glossary', 'library']
plan.sort(
  (a, b) =>
    phases.indexOf(a.kind) - phases.indexOf(b.kind) ||
    a.order - b.order ||
    a.title.localeCompare(b.title, 'en') ||
    a.id.localeCompare(b.id),
)
if (
  !phases.every((kind) => plan.some((x) => x.kind === kind)) ||
  book.length !== plan.filter((x) => x.kind === 'ebook').length
)
  throw Error('Incomplete local corpus')
await writeFile('.review.local/sm-plan.json', JSON.stringify(plan), { mode: 0o600 })
for (const phase of phases) {
  const docs = plan.filter((x) => x.kind === phase)
  console.log(phase, docs.length, docs[0].section, docs[0].title, docs.at(-1)?.title)
}
