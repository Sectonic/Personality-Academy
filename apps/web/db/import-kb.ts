import { Database } from 'bun:sqlite'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { db } from '../src/server/db'

const path = process.env.OPS_SQLITE_PATH || '/Volumes/VeneDev/Sujal/Projects/ops-kb-data/ops.sqlite'
const input = new Database(path, { readonly: true })
const sql = db()
type Source = { id: string; kind: string; title: string; body: string }
type Chunk = { id: number; source_id: string; first: number; last: number; vector: Uint8Array }

function int(value: number) {
  const bytes = Buffer.alloc(4)
  bytes.writeInt32BE(value)
  return bytes
}

// PostgreSQL binary COPY uses network byte order. halfvec starts with
// int16 dimensions and a reserved zero before the IEEE 754 half values.
function* records(lines: Map<string, string[]>) {
  yield Buffer.from('5047434f50590aff0d0a000000000000000000', 'hex')
  const chunks = input.query<Chunk, []>('select id,source_id,first,last,vector from chunks')
  for (const row of chunks.iterate()) {
    const body = lines.get(row.source_id)
    if (
      !body ||
      row.first < 1 ||
      row.last < row.first ||
      row.last > body.length ||
      row.vector.length !== 2048
    )
      throw Error('Invalid chunk ' + row.id)
    const fields = [
      int(row.id),
      Buffer.from(row.source_id),
      int(row.first),
      int(row.last),
      Buffer.from(body.slice(row.first - 1, row.last).join('\n')),
      Buffer.concat([Buffer.from([4, 0, 0, 0]), Buffer.from(row.vector).swap16()]),
    ]
    yield Buffer.concat([
      Buffer.from([0, fields.length]),
      ...fields.flatMap((field) => [int(field.length), field]),
    ])
  }
  yield Buffer.from([255, 255])
}

try {
  const meta = input.query<{ revision: string }, []>('select revision from meta').get()
  if (meta?.revision !== 'azure:text-embedding-3-large:1024:float16') throw Error('Unsupported index')
  const lines = new Map<string, string[]>()
  const sources = input
    .query<Source, []>('select * from sources')
    .all()
    .map((source) => {
      const body: string[] = JSON.parse(source.body)
      lines.set(source.id, body)
      return { ...source, body: body.join('\n') }
    })
  await sql.begin(async (tx) => {
    for (let i = 0; i < sources.length; i += 100) {
      await tx`insert into kb_sources as s ${tx(sources.slice(i, i + 100))}
        on conflict(id) do update set kind=excluded.kind,title=excluded.title,body=excluded.body
        where (s.kind,s.title,s.body) is distinct from (excluded.kind,excluded.title,excluded.body)`
    }
    await tx`create temp table incoming on commit drop as
      select id,source_id,first_pos,last_pos,content,embedding from kb_chunks with no data`
    const stream = await tx`copy incoming from stdin binary`.writable()
    await pipeline(Readable.from(records(lines)), stream)
    const [state] = await tx`select not exists(select from kb_chunks) as fresh`
    if (state.fresh) await tx`drop index if exists kb_chunks_embedding`
    await tx`insert into kb_chunks as c (id,source_id,first_pos,last_pos,content,embedding)
      select * from incoming on conflict(id) do update set source_id=excluded.source_id,
      first_pos=excluded.first_pos,last_pos=excluded.last_pos,content=excluded.content,embedding=excluded.embedding
      where (c.source_id,c.first_pos,c.last_pos,c.content,c.embedding) is distinct from
        (excluded.source_id,excluded.first_pos,excluded.last_pos,excluded.content,excluded.embedding)`
    if (state.fresh) {
      await tx`set local maintenance_work_mem='512MB'`
      await tx`create index kb_chunks_embedding on kb_chunks using hnsw(embedding halfvec_cosine_ops)`
    }
    await tx`analyze kb_sources`
    await tx`analyze kb_chunks`
  })
  console.log(
    await sql`select (select count(*) from kb_sources) as sources, count(*) as chunks,
    count(embedding) as embeddings from kb_chunks`,
  )
} finally {
  input.close()
  await sql.end()
}
