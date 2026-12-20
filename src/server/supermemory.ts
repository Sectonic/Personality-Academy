export const namespace = 'sujal-personality-academy-v2'
export const endpoint = 'https://api.supermemory.ai/ns/' + namespace

// Never expose a generic HTTP client to the agent. Both the resource and the
// namespace are fixed here. The server credential has only "read" access.
import { z } from 'zod'
const collection = 'ops-curated-v1'
const metadata = z.object({
  collection: z.literal(collection),
  sourceId: z.string(),
  kind: z.enum(['ebook', 'glossary', 'library']),
  title: z.string(),
  section: z.string(),
})
const result = z.object({
  chunk: z.string().nullish(),
  isInference: z.boolean().optional(),
  metadata: z.unknown(),
  included: z.object({ document: z.object({ metadata: z.unknown() }).nullish() }).nullish(),
})
export async function recallOps(query: string, signal?: AbortSignal, kind?: z.infer<typeof metadata>['kind']) {
  const key = process.env.PA_SUPERMEMORY_READ_KEY
  if (!key || !query.trim()) return []
  try {
    const res = await fetch(endpoint + '/search', {
      method: 'POST',
      redirect: 'error',
      headers: {
        Authorization: 'Bearer ' + key,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query: query.slice(0, 300),
        limit: 10,
        // Retrieve the curated claims themselves, excluding pilot documents and inferred memories.
        filter: { field: 'collection', operator: 'eq', value: collection },
        searchMode: 'chunks',
        include: { documents: true },
        rerank: 'order',
      }),
      signal: AbortSignal.any([AbortSignal.timeout(3500), ...(signal ? [signal] : [])]),
    })
    if (!res.ok) throw Error('Search unavailable')
    const data = z.object({ results: z.array(z.unknown()) }).parse(await res.json())
    const hits = []
    const seen = new Set<string>()
    for (const item of data.results) {
      const hit = result.safeParse(item).data
      if (!hit || hit.isInference) continue
      const source = metadata.safeParse(hit.metadata).data ?? metadata.safeParse(hit.included?.document?.metadata).data
      const excerpt = hit.chunk
      if (!source || (kind && source.kind !== kind) || !excerpt || seen.has(source.sourceId)) continue
      seen.add(source.sourceId)
      hits.push({ ...source, excerpt: excerpt.slice(0, 1400), form: 'paraphrase' })
      if (hits.length >= 4) break
    }
    return hits
  } catch {
    if (!signal?.aborted) console.warn('[OPS] Supermemory unavailable, local search remains available')
    return []
  }
}

// Only public theory terms leave the server for automatic retrieval. Never
// send a transcript, chat history, or personal anecdote as a search query.
export function theoryTerms(question: string) {
  const terms =
    question.match(
      /\b(?:Objective Personality|OPS|(?:128|512|2048)(?: types?)?|social types?|function stacks?|information animals?|energy animals?|savior animals?|demon animals?|observer axis|decider axis|human needs|single decider|single observer|double decider|double observer|organize|gather|self above tribe|tribe above self|tidal waves?|quadras?|activation|sexual modalities|sensory|intuition|personality type|animal stacks?|double activat(?:ion|ed)|saviors?|demons?|modalit(?:y|ies)|masculine|feminine|introversion|extroversion|observers?|deciders?|jumpers?|glass lizard|energy dom(?:inant)?|information dom(?:inant)?|[NSTFOD][ie]|[MF]{2}|[CBPS]{4})\b/gi,
    ) ?? []
  if (!terms.length && !/\b(?:animals?|consume|play|sleep|blast)\b/i.test(question)) return ''
  if (
    !terms.length &&
    !/\b(?:animals?|consume|play|sleep|blast)\b.*\b(?:animals?|consume|play|sleep|blast)\b/i.test(question)
  )
    return ''
  const animals = question.match(/\b(?:animals?|consume|play|sleep|blast)\b/gi) ?? []
  return [...new Set([...terms, ...animals])].join(' ')
}
