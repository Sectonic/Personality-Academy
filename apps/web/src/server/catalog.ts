import { tool } from 'ai'
import { z } from 'zod'
import { db } from './db'
import { recallOps, recallWindow } from './supermemory'

type Source = 'ebook' | 'library' | 'glossary'
type Hit = { sourceId: string; kind: Source; title: string; startLine: number; excerpt: string }
const aliases: Record<string, string> = {
  da: 'double activated',
  'masculine de': 'masculine functions',
  'feminine de': 'feminine function',
}

export async function localPassages(query: string, source?: Source) {
  const sql = db()
  if (source === 'glossary') {
    const key = query.toLowerCase().replace(/[-_]+/g, ' ')
    const term = Object.hasOwn(aliases, key) ? aliases[key] : key
    return sql<Hit[]>`select id "sourceId", kind,title,1 "startLine",
      left(array_to_string(body,' '),2400) excerpt from ops_source
      where kind='glossary' and (strpos(replace(lower(title),'-',' '),${term})>0 or lower(id)=${'glossary:' + key})
      order by (lower(title)=${term}) desc,(strpos(lower(title),${'(' + key + ')'})>0) desc,
      starts_with(lower(title),${term}) desc, length(title),title limit 3`
  }
  return sql<Hit[]>`with matches as (
    select distinct on (source_id) source_id,first_line,ts_rank_cd(terms,q,32) score
    from ops_chunk,plainto_tsquery('english',${query}) q
    where terms @@ q and starts_with(source_id,${source ? source + ':' : ''})
    order by source_id,score desc,first_line
  ) select source_id "sourceId",kind,title,case when kind='ebook' then 1 else first_line end "startLine",
    left(array_to_string(case when kind='ebook' then body else body[first_line:first_line+23] end,' '),3200) excerpt
    from matches join ops_source on id=source_id order by score desc,source_id limit 3`
}

export const knowledgeInput = z
  .object({
    query: z.string().trim().min(1).max(180),
    source: z.enum(['ebook', 'glossary', 'library']).optional(),
  })
  .strict()

export function knowledgeTool(window = recallWindow()) {
  return tool({
    description:
      'Search Objective Personality sources. Query with a concise concept phrase such as "Social Type 4", "NT Consume", or "FM modalities". Omit personal details. Omit source for semantic search. When the user names the glossary, ebook or library, set source to it and stay with it, even if it has no match. For a glossary term use just its name or abbreviation. Library means class transcripts. Check form before quoting. Paraphrases are teaching notes.',
    inputSchema: knowledgeInput,
    execute: async ({ query, source }, { abortSignal }) => {
      if (source) {
        const passages = await localPassages(query, source)
        if (passages.length) return passages
      }
      const hits = source === 'glossary' ? [] : await recallOps(query, abortSignal, source, window)
      if (!source && !hits.length) {
        const passages = await localPassages(query)
        if (passages.length) return passages
      }
      return hits.length
        ? hits
        : { message: 'No matching OPS source. Try fewer keywords once or say you could not verify it.' }
    },
  })
}
