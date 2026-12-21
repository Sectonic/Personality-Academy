// Stream the corrected, redacted training edition straight into local Postgres.
import { db } from '../src/server/db'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
const [, , root, index] = process.argv
if (!root || !index) throw Error('Usage: bun db/catalog.ts <SFT root> <ops.sqlite>')
const child = Bun.spawn([root + '/.venv/bin/python', '-B', 'db/catalog.py', root, index], {
  stdout: 'pipe',
  stderr: 'inherit',
})
const sql = db()
try {
  await sql.begin(async (tx) => {
    await tx`delete from ops_source`
    for await (const line of createInterface({ input: Readable.from(child.stdout) })) {
      const [id, kind, title, body] = JSON.parse(line)
      await tx`insert into ops_source values (${id},${kind},${title},${body}::text[])`
    }
    if ((await child.exited) !== 0) throw Error('Catalog export failed')
    await tx`insert into ops_chunk
      select id, n, setweight(to_tsvector('english',title),'A') ||
        to_tsvector('english',array_to_string(body[n:n+9],' '))
      from ops_source cross join lateral generate_series(1,cardinality(body),8) n`
  })
  console.table(await sql`select kind,count(*) from ops_source group by kind`)
} finally {
  child.kill()
  await sql.end()
}
