import type { Database } from 'bun:sqlite'

const model = 'text-embedding-3-large'
const dimensions = 1024

export async function azure(query: string) {
  const { AZURE_OPENAI_ENDPOINT: endpoint, AZURE_OPENAI_API_KEY: key } = process.env
  if (!endpoint || !key) return
  const url = new URL(endpoint)
  if (url.protocol !== 'https:' || !/\.(openai|cognitiveservices)\.azure\.com$/.test(url.hostname)) return
  const response = await fetch(`https://${url.hostname}/openai/v1/embeddings`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
    headers: { 'Content-Type': 'application/json', 'api-key': key },
    body: JSON.stringify({ model, input: [query], dimensions, encoding_format: 'base64' }),
  })
  if (!response.ok) return
  const data = (await response.json()) as { model: string; data: { embedding: string; index: number }[] }
  if (data.model !== model || data.data.length !== 1 || data.data[0].index !== 0) return
  const bytes = Buffer.from(data.data[0].embedding, 'base64')
  if (bytes.length !== dimensions * 4) return
  const vector = Float32Array.from({ length: dimensions }, (_, i) => bytes.readFloatLE(i * 4))
  const norm = Math.hypot(...vector)
  if (norm > 0 && Number.isFinite(norm)) return vector.map((x) => x / norm)
}

export function loadVectors(db: Database) {
  const meta = db.query<{ revision: string }, []>('select revision from meta').get()
  if (meta?.revision !== `azure:${model}:${dimensions}:float16`) throw Error('Unsupported index')
  const rows = db.query<{ id: number; vector: Uint8Array }, []>('select id, vector from chunks')
  const vectors = new Map<number, Float32Array>()
  for (const { id, vector } of rows.iterate()) {
    if (vector.length !== dimensions * 2) throw Error('Invalid vector')
    const bytes = new DataView(vector.buffer, vector.byteOffset, vector.length)
    const values = new Float32Array(dimensions)
    for (let i = 0; i < dimensions; i++) values[i] = bytes.getFloat16(i * 2, true)
    vectors.set(id, values)
  }
  return vectors
}

export function nearest(
  vectors: Map<number, Float32Array>,
  query: Float32Array,
  accept: (id: number) => boolean,
) {
  const scores = []
  for (const [id, values] of vectors) {
    if (!accept(id)) continue
    let score = 0
    for (let i = 0; i < dimensions; i++) score += values[i] * query[i]
    if (score > 0) scores.push({ id, score })
  }
  return scores
    .sort((a, b) => b.score - a.score)
    .slice(0, 100)
    .map((row) => row.id)
}
