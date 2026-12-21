import { Database } from 'bun:sqlite'
import { azure, loadVectors, nearest } from './embeddings'

export const defaultPath = '/Volumes/VeneDev/Sujal/Projects/ops-kb-data/ops.sqlite'
type Source = { source_id: string; kind: string; title: string }
type Chunk = { id: number; source_id: string; first: number; last: number }
type Rules = {
  subjectSlug?: string
  excludeTerms?: string[]
  excludeSourceIds?: string[]
  excludeKinds?: string[]
}

export function matcher(rules: Rules) {
  const words = rules.subjectSlug?.split(/[-_\s]+/).filter(Boolean) ?? []
  const terms = [...(rules.excludeTerms ?? []), ...words, words.join(' ')].filter(Boolean)
  if (!terms.length) return
  const patterns = terms.map((term) =>
    term
      .trim()
      .split(/\s+/)
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
      .join('\\s+'),
  )
  return new RegExp(String.raw`(?<![\p{L}\p{N}_])(?:${patterns.join('|')})(?![\p{L}\p{N}_])`, 'iu')
}

export function jargon(text: string) {
  let s = text.toLowerCase()
  if (!/social\s*(?:type\s*)?#/.test(s)) s = s.replace(/(?<!\w)#([1-4])s?\b/g, 'socialtype$1 social')
  return (
    s
      .replace(/\bsocial\s*(?:type\s*)?#?\s*([1-4])\b/g, 'socialtype$1 social')
      .replace(
        /\b([mf])[- ](de|di|ne|ni|se|si|te|ti|fe|fi)\b/g,
        (_, m, f) => (m === 'm' ? 'masculine ' : 'feminine ') + f,
      )
      .replace(/\b([bcps]{2})\/([bcps])\(([bcps])\)/g, 'stack$1$2$3')
      .normalize('NFKD')
      .replace(/[\u0300-\u036f\u200b-\u200d]/g, '')
      .replace(/['’]s\b|['’]/g, '')
      .match(/[a-z0-9]+/g)
      ?.join(' ') ?? ''
  )
}

const stop = new Set('the a an when what how why does do in to can and of is on for'.split(' '))
const aliases = new Map(
  Object.entries({
    'masculine de': 'masculine functions',
    'feminine de': 'feminine function',
    da: 'double activated',
    oe: 'extroverted observer oe',
    oi: 'introverted observer oi',
    de: 'extroverted decider de',
    di: 'introverted decider di',
  }),
)

export function openCorpus(path = process.env.OPS_SQLITE_PATH || defaultPath, embed = azure) {
  const db = new Database(path, { readonly: true })
  const sources = new Map(
    db
      .query<Source, []>('select id source_id, kind, title from sources')
      .all()
      .map((s) => [s.source_id, s]),
  )
  const chunks = new Map<number, Chunk>()
  const bySource = new Map<string, number[]>()
  for (const chunk of db.query<Chunk, []>('select id, source_id, first, last from chunks').iterate()) {
    chunks.set(chunk.id, chunk)
    const ids = bySource.get(chunk.source_id) ?? []
    ids.push(chunk.id)
    bySource.set(chunk.source_id, ids)
  }
  const body = db.query<{ body: string }, [string]>('select body from sources where id=?')
  const lines = (id: string): string[] => JSON.parse(body.get(id)!.body)
  const text = db.query<{ body: string }, [number]>('select body from ft where rowid=?')
  const lexical = db.query<{ id: number }, [string, string | null, string | null]>(`
    select ft.rowid id from ft join chunks c on c.id=ft.rowid
    where ft match ? and (? is null or c.source_id glob ?)
    order by bm25(ft), ft.rowid limit 100`)
  let vectors: ReturnType<typeof loadVectors> | undefined

  function session(rules: Rules) {
    const pattern = matcher(rules)
    const decisions = new Map<string, boolean>()
    // A passage can start far from the blocked phrase. Decide once per whole source,
    // including indexed chunks where timestamp and speaker removal can join words.
    function allowed(id: string) {
      const source = sources.get(id)
      if (!source) return false
      if (decisions.has(id)) return decisions.get(id)!
      const blocked =
        rules.excludeSourceIds?.includes(id) ||
        rules.excludeKinds?.includes(source.kind) ||
        (pattern &&
          (pattern.test(source.title) ||
            pattern.test(id) ||
            pattern.test(lines(id).join('\n')) ||
            bySource.get(id)?.some((chunk) => pattern.test(text.get(chunk)!.body))))
      decisions.set(id, !blocked)
      return !blocked
    }

    function passage(id: string, start: number, end: number) {
      if (!allowed(id)) return
      const content = lines(id)
      if (start > content.length) return
      return {
        ...sources.get(id)!,
        start,
        end: Math.min(end, content.length),
        lines: content.slice(start - 1, end),
      }
    }

    function glossary(term: string, limit: number) {
      const key = jargon(term)
      const q = /^socialtype[1-4]/.test(key) ? 'social types' : (aliases.get(key) ?? key)
      const candidates = []
      for (const s of sources.values()) {
        if (s.kind !== 'glossary') continue
        const name = jargon(s.title)
        if (name.includes(q)) candidates.push({ s, rank: name === q ? 0 : name.startsWith(q) ? 1 : 2 })
      }
      candidates.sort((a, b) => a.rank - b.rank || a.s.title.length - b.s.title.length)
      const hits: (Source & { snippet: string })[] = []
      let filtered = 0
      for (const { s } of candidates) {
        if (!allowed(s.source_id)) {
          filtered++
          if (jargon(s.title) === q) return { hits: [], filtered }
          continue
        }
        hits.push({ ...s, snippet: lines(s.source_id).slice(0, 4).join(' ').slice(0, 750) })
        if (hits.length === limit) break
      }
      return { hits, filtered }
    }

    async function search(query: string, limit: number, kind?: string) {
      const q = jargon(query)
      const terms = q.split(' ').filter((w) => !stop.has(w))
      const scores = new Map<number, number>()
      const filtered = new Set<number>()
      // Weighted reciprocal rank fusion. Excluded chunks never occupy a rank.
      function fuse(ids: number[], weight: number) {
        let rank = 0
        for (const id of ids) {
          if (!allowed(chunks.get(id)!.source_id)) {
            filtered.add(id)
            continue
          }
          scores.set(id, (scores.get(id) ?? 0) + weight / (10 + ++rank))
        }
      }
      const vector = await embed(query).catch(() => undefined)
      if (vector) {
        vectors ??= loadVectors(db)
        fuse(
          nearest(vectors, vector, (id) => !kind || sources.get(chunks.get(id)!.source_id)?.kind === kind),
          2,
        )
      }
      for (const [expression, weight] of [
        [`terms : (${(terms.length ? terms : q.split(' ')).join(' OR ')})`, 1],
        [`terms : "${q}"`, 3],
      ] as const) {
        fuse(
          lexical.all(expression, kind ?? null, kind ? kind + ':*' : null).map((row) => row.id),
          weight,
        )
      }
      const hits = [...scores]
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([id]) => {
          const { source_id, first, last } = chunks.get(id)!
          const content = text.get(id)!.body
          const offset = Math.max(0, content.toLowerCase().indexOf(query.toLowerCase()) - 200)
          return {
            ...sources.get(source_id)!,
            start: first,
            end: last,
            snippet: content.slice(offset, offset + 650),
          }
        })
      return { mode: vector ? 'hybrid' : 'fts', hits, filtered: filtered.size }
    }
    return { search, glossary, passage }
  }
  return { session, close: () => db.close() }
}
