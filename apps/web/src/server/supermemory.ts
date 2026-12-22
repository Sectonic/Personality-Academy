import { createHash } from 'node:crypto'
import { z } from 'zod'
import { db } from './db'

export const namespace = 'sujal-personality-academy-v2'
export const endpoint = 'https://api.supermemory.ai/ns/' + namespace
const collection = 'ops-curated-v1'
const metadata = z.object({
  collection: z.literal(collection),
  sourceId: z.string(),
  kind: z.enum(['ebook', 'glossary', 'library']),
  title: z.string(),
  section: z.string(),
})
const related = z.array(z.object({ id: z.string() }))
const result = z.object({
  id: z.string(),
  memory: z.string().nullish(),
  chunk: z.string().nullish(),
  isInference: z.boolean().optional(),
  isLatest: z.boolean().optional(),
  similarity: z.number().nullish(),
  metadata: z.unknown(),
  included: z
    .object({
      document: z.object({ metadata: z.unknown() }).nullish(),
      related: z.object({ parents: related, children: related, siblings: related }).nullish(),
    })
    .nullish(),
})

export function conversationQuery(messages: { role: string; content: string }[]) {
  // Search from the user's words only. A wrong assistant reply must not steer the next recall.
  const users = messages.filter((message) => message.role === 'user')
  return users
    .slice(-3)
    .map(({ content }, i, turns) => {
      const text = content.split('\nDisplayed: ')[0].replace(/https?:\/\/\S+|\S+@\S+|\b\d{7,}\b/g, '[redacted]')
      return text.slice(0, i === turns.length - 1 ? 800 : 350)
    })
    .join('\n')
}

export function recallWindow(previous: string[] = []) {
  const seen = new Set(previous)
  const used: string[] = []
  return {
    used,
    accept(id: string, text: string) {
      const hash = createHash('sha256').update(text.trim().toLowerCase().replace(/\s+/g, ' ')).digest('hex')
      if (seen.has(id) || seen.has(hash)) return false
      seen.add(id)
      seen.add(hash)
      used.push(id, hash)
      return true
    },
  }
}

// The current user message plus seven completed user/assistant pairs make 15 messages.
export async function recentRecall(visitor: string, thread: string, run: string) {
  const rows = await db()<{ recall_keys: string[] }[]>`
    select recall_keys from chat_turn where visitor=${visitor} and thread=${thread} and status='done'
      and id < (select id from chat_turn where visitor=${visitor} and thread=${thread} and run_id=${run})
    order by id desc limit 7`
  return recallWindow(rows.flatMap((row) => row.recall_keys))
}

// Ranked, current memories and document chunks from the curated OPS collection. Throws when unavailable.
export async function searchCurated(
  query: string,
  { limit, rewriteQuery = false, signal }: { limit: number; rewriteQuery?: boolean; signal: AbortSignal },
) {
  const key = process.env.PA_SUPERMEMORY_READ_KEY
  if (!key) throw Error('Supermemory is not configured')
  const res = await fetch(endpoint + '/search', {
    method: 'POST',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query,
      limit,
      filter: { field: 'collection', operator: 'eq', value: collection },
      searchMode: 'hybrid',
      rewriteQuery,
      include: { documents: true, related: true },
      rerank: 'order',
    }),
    signal,
  })
  if (!res.ok) throw Error('Supermemory returned HTTP ' + res.status)
  const data = z.object({ results: z.array(z.unknown()) }).parse(await res.json())
  return data.results.flatMap((item) => {
    const hit = result.safeParse(item).data
    if (!hit || hit.isLatest === false) return []
    const source = metadata.safeParse(hit.metadata).data ?? metadata.safeParse(hit.included?.document?.metadata).data
    const text = (hit.memory || hit.chunk)?.trim()
    if (!source || !text) return []
    const type: 'memory' | 'chunk' = hit.memory ? 'memory' : 'chunk'
    const { id, isInference, similarity, included } = hit
    return [{ id, type, text, source, similarity, isInference, related: included?.related }]
  })
}
export type CuratedHit = Awaited<ReturnType<typeof searchCurated>>[number]

export async function recallOps(
  query: string,
  signal?: AbortSignal,
  kind?: z.infer<typeof metadata>['kind'],
  window = recallWindow(),
  automatic = false,
) {
  if (!process.env.PA_SUPERMEMORY_READ_KEY || !query.trim()) return []
  try {
    const found = await searchCurated(query, {
      limit: 20,
      rewriteQuery: automatic,
      signal: AbortSignal.any([AbortSignal.timeout(4500), ...(signal ? [signal] : [])]),
    })
    const candidates = found.flatMap(({ id, type, text, source, isInference, related }) => {
      if (kind && source.kind !== kind) return []
      const form = isInference ? 'inference' : type === 'memory' ? 'memory' : 'paraphrase'
      return [{ id, related, passage: { ...source, excerpt: text.slice(0, 1400), form } }]
    })
    // Only follow edges to memories Supermemory also ranked for this query.
    const connected = new Set<string>()
    const hits = []
    while (candidates.length && hits.length < 5) {
      const index = candidates.findIndex((c) => connected.has(c.id))
      const [next] = candidates.splice(Math.max(index, 0), 1)
      if (!window.accept(next.id, next.passage.excerpt)) continue
      hits.push(next.passage)
      for (const edge of Object.values(next.related ?? {}).flat()) connected.add(edge.id)
    }
    return hits
  } catch {
    if (!signal?.aborted) console.warn('[OPS] Supermemory unavailable, local search remains available')
    return []
  }
}
