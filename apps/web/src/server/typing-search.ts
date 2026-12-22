import type { TransactionSql } from 'postgres'
import { z } from 'zod'
import type { CuratedHit } from './supermemory'

export async function embed(query: string) {
  const { AZURE_OPENAI_ENDPOINT: endpoint, AZURE_OPENAI_API_KEY: azure, OPENAI_API_KEY: key } = process.env
  let url = 'https://api.openai.com/v1/embeddings'
  const headers = new Headers({ 'Content-Type': 'application/json' })
  if (endpoint && azure) {
    const host = new URL(endpoint)
    if (host.protocol !== 'https:' || !/\.(openai|cognitiveservices)\.azure\.com$/.test(host.hostname)) return
    url = host.origin + '/openai/v1/embeddings'
    headers.set('api-key', azure)
  } else if (key) headers.set('Authorization', 'Bearer ' + key)
  else return
  const response = await fetch(url, {
    method: 'POST',
    headers,
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ model: 'text-embedding-3-large', input: query, dimensions: 1024 }),
  })
  if (!response.ok) return
  const result = z
    .object({ data: z.array(z.object({ embedding: z.array(z.number()).length(1024) })) })
    .parse(await response.json())
  const vector = result.data[0]?.embedding
  if (vector?.some((x) => x !== 0) && vector.every((x) => Math.abs(x) <= 1)) return vector
}

export type Rules = {
  exclude_terms: string[]
  subject_name: string | null
  exclude_source_ids: string[]
  exclude_kinds: string[]
}
export function matcher(session: Rules) {
  const terms = [...session.exclude_terms, session.subject_name].filter((t): t is string => !!t)
  if (!terms.length) return
  const alternatives = terms.map((term) =>
    term
      .trim()
      .split(/\s+/)
      .map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('\\s+'),
  )
  return new RegExp(String.raw`(?<![\p{L}\p{N}_])(?:${alternatives.join('|')})(?![\p{L}\p{N}_])`, 'iu')
}

export type Source = { source_id: string; title: string; kind: string; body: string }
export function allowed(session: Rules, pattern: RegExp | undefined, source: Source) {
  return (
    !session.exclude_source_ids.includes(source.source_id) &&
    !session.exclude_kinds.includes(source.kind) &&
    !pattern?.test(source.source_id) &&
    !pattern?.test(source.title) &&
    !pattern?.test(source.body)
  )
}

// Distilled text can name a subject that the transcript misspells, so a source is judged on its
// original body plus everything Supermemory returned for it. Sources missing from Postgres are dropped.
export function curatedHits(
  found: CuratedHit[],
  rows: Source[],
  limit: number,
  accept: (source: Source) => boolean,
) {
  const sources = new Map(rows.map((row) => [row.source_id, { ...row }]))
  for (const { source, text } of found) {
    const row = sources.get(source.sourceId)
    if (row) row.body += ['', source.title, source.section, text].join('\n|\n')
  }
  const hits = []
  for (const { type, text, similarity, source } of found) {
    const row = sources.get(source.sourceId)
    if (!row || !accept(row)) continue
    const { sourceId, kind, title, section } = source
    hits.push({ type, sourceId, kind, title, section, similarity, text })
    if (hits.length === limit) break
  }
  return hits
}

type Candidate = { source_id: string; start: number; end: number; content: string }
export async function search(
  sql: TransactionSql,
  query: string,
  kind: string | undefined,
  vector: number[] | undefined,
) {
  const scope = kind ? sql`source_id in (select id from kb_sources where kind=${kind})` : sql`true`
  // Materialize the distance-ordered LIMIT before joining so HNSW can service it.
  const semantic = vector
    ? sql`select id, embedding <=> ${JSON.stringify(vector)}::halfvec as distance
    from kb_chunks where ${scope} order by distance limit 100`
    : sql`select null::integer id, 0 as distance where false`
  return sql<Candidate[]>`
    with nearest as materialized (${semantic}),
    lexical as materialized (
      select id, ts_rank_cd(content_tsv, q) as score
      from kb_chunks, plainto_tsquery('english', ${query}) q
      where content_tsv @@ q and ${scope} order by score desc, id limit 100
    ), ranks as (
      select id, row_number() over(order by distance,id) as rank from nearest
      union all
      select id, row_number() over(order by score desc,id) from lexical
    ), fused as (
      select id, sum(1.0/(60+rank)) as score from ranks group by id
    )
    select c.source_id,c.first_pos as start,c.last_pos as end,c.content
    from fused join kb_chunks c using(id)
    order by fused.score desc,c.id`
}
