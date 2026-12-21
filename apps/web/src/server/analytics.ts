import { z } from 'zod'
import { allTypes, normalizeCode, parseType } from '../codec'
import type { AnalyticsChart, ParsedType, Search } from '../contracts'
import { ANIMALS, codeOf, orderCode, stackOf, type Animal } from '../ops'
import { db } from './db'
import { conditions, filters } from './people'

const titles = {
  match: 'Share of profiles', type: 'Full OPS types', pair: 'Savior pairs', family: 'Function families', stack: 'Animal stacks',
  firstAnimal: 'First Animal', secondAnimal: 'Second Animal', thirdAnimal: 'Third Animal', lastAnimal: 'Last Animal',
  first: 'Lead function', second: 'Second function', observer: 'Savior observer', decider: 'Savior decider',
  perception: 'Sensory or Intuition', judgment: 'Thinking or Feeling', lead: 'Observers and Deciders',
  modality: 'Modalities', social: 'Social Types', energy: 'Introversion and Extroversion',
} as const
type Dimension = keyof typeof titles

export const analyticsInput = z.object({
  graph: z.enum(['bars','columns','donut']).optional().describe('Use donut for parts of a whole, columns for short labels like Animals, bars for rankings, long labels or multiple cohorts.'),
  offset: z.number().int().min(0).max(511).optional().describe('Skip this many ordered categories before taking top or bottom. For ranks 11–15 use offset 10, top 5.'),
  display: z.boolean().optional().describe('False for a single numeric lookup without a chart. Default true for visual comparisons and rankings.'),
  dimension: z.enum(Object.keys(titles) as [Dimension, ...Dimension[]]),
  categories: z.array(z.string().trim().min(1).max(45)).min(1).max(12).optional()
    .describe('Only show these categories, e.g. ["NF","SF"] or ["Play","Sleep"]. Their share uses the entire cohort.'),
  anyOf: z.array(filters.omit({ name: true })).min(1).max(4).optional()
    .describe('Only for dimension match. Show one combined share matching ANY filter, counting each person once.'),
  cohorts: z.array(filters.omit({ name: true })).min(1).max(3).optional()
    .describe('One filter per population. Omit for all listed people. Use multiple only to compare distributions WITHIN different groups.'),
  bottom: z.number().int().min(1).max(12).optional().describe('Least common first. Use 8 if no number requested. Excludes zero counts by default.'),
  includeZero: z.boolean().optional().describe('Only with bottom, when explicitly asked to include missing or unrepresented categories.'),
  top: z.number().int().min(1).max(12).optional().describe('Only the top N categories. Omit for a general distribution.'),
}).strict()
type Query = z.infer<typeof analyticsInput>
type Breakdown = Exclude<Dimension, 'match'>

function category(t: ParsedType, dimension: Breakdown): string {
  const { observer, decider } = stackOf(t)[0]
  switch (dimension) {
    case 'family': return observer[0] + decider[0]
    case 'type': return codeOf(t)
    case 'pair': return t.saviors.join('/')
    case 'first': return t.saviors[0]
    case 'second': return t.saviors[1]
    case 'observer': return observer
    case 'decider': return decider
    case 'perception': return observer[0] === 'N' ? 'Intuition' : 'Sensory'
    case 'judgment': return decider[0] === 'T' ? 'Thinking' : 'Feeling'
    case 'lead': return observer === t.saviors[0] ? 'Observer' : 'Decider'
    case 'modality': return t.mod
    case 'social': return t.social ? '#' + t.social : 'Unrecorded'
    case 'energy': return 'SC'.includes(t.order[3]) ? 'Extroversion' : 'Introversion'
    case 'stack': return orderCode(t.order)
    default: {
      const index = { firstAnimal: 0, secondAnimal: 1, thirdAnimal: 2, lastAnimal: 3 }[dimension]
      return ANIMALS[t.order[index] as Animal].name
    }
  }
}

function cohortLabel(q: Search) {
  const pair = q.first && q.second ? q.first + '/' + q.second : q.first ? q.first + ' first' : q.second ? q.second + ' second' : ''
  return [q.family, q.coins?.join(' '), q.mod, pair, q.savior && q.savior + ' Savior',
    q.animals?.length === 1 ? ANIMALS[q.animals as Animal].name + ' first' : q.animals,
    q.lastAnimal && ANIMALS[q.lastAnimal].name + ' last', q.social && '#' + q.social].filter(Boolean).join(' · ') || 'All profiles'
}

const types = [...allTypes().values()]
function categoriesOf(dimension: Breakdown) {
  const values = dimension === 'social' ? ['#1','#2','#3','#4','Unrecorded'] : types.map((t) => category(t, dimension))
  const labels = new Map(values.map((label) => [normalizeCode(label), label]))
  if (dimension.endsWith('Animal')) for (const [k,v] of Object.entries(ANIMALS)) labels.set(k,v.name)
  if (dimension === 'perception' || dimension === 'judgment') {
    for (const v of values) labels.set(v === 'Intuition' ? 'N' : v[0], v)
  }
  return labels
}

// A missing category must still be possible within the requested cohort.
async function possibleCategories(cohorts: Search[], dimension: Breakdown) {
  const sql = db()
  const keys = new Set<string>()
  for (const { social, ...typeFilters } of cohorts) {
    if (dimension === 'social') {
      for (const label of social ? ['#' + social] : categoriesOf(dimension).values()) keys.add(label)
      continue
    }
    const rows = await sql<{ code: string }[]>`select t.code from ops_type t where true ${conditions(typeFilters)}`
    for (const { code } of rows) {
      const type = parseType(code)
      if (type) keys.add(category(type, dimension))
    }
  }
  return keys
}

async function population(q: Search) {
  const sql = db()
  return sql<{ code:string; social:ParsedType['social']; n:number }[]>`
    select t.code, p.social, count(*)::int as n
    from person p join ops_type t on t.code=p.type_code
    where p.listed ${conditions(q)}
    group by t.code, p.social`
}

type Population = Awaited<ReturnType<typeof population>>

function countsFor(q: Search, dimension: Breakdown, rows: Population) {
  const counts = new Map<string, number>()
  let total = 0
  for (const { code, social, n } of rows) {
    const t = parseType(code)
    if (!t) throw Error('Invalid directory type')
    const key = category({ ...t, social }, dimension)
    counts.set(key, (counts.get(key) ?? 0) + n)
    total += n
  }
  return { label: cohortLabel(q), counts, total }
}

// Count the union in one pass. A profile satisfying two criteria still has one vote.
async function matchingChart(cohorts: Search[], targets: Search[]): Promise<AnalyticsChart | { error: string }> {
  if (!targets.length || targets.some((t) => !Object.keys(t).length)) return { error: 'Specify the group to count in anyOf.' }
  const sql = db()
  const matches = targets.reduce((expr, t) => sql`${expr} or (true ${conditions(t)})`, sql`false`)
  const series = await Promise.all(cohorts.map(async (q) => {
    const [row] = await sql<{ total: number; n: number }[]>`
      select count(*)::int as total, count(*) filter (where ${matches})::int as n
      from person p join ops_type t on t.code=p.type_code
      where p.listed ${conditions(q)}`
    return { label: cohortLabel(q), total: row.total, counts: [row.n, row.total - row.n] }
  }))
  if (series.some((s) => !s.total)) return { error: 'No profiles in the requested denominator.' }
  return { title: titles.match, dimension: 'match', ranked: false, labels: [targets.map(cohortLabel).join(' or '), 'Others'], series }
}

export function analyze(query: Query) {
  return breakdown(query, population)
}

// All three views use the same snapshot, even during a directory refresh.
export async function directoryOverview() {
  const rows = await population({})
  const queries: Query[] = [
    { dimension: 'family', graph: 'donut' },
    { dimension: 'firstAnimal', graph: 'columns' },
    { dimension: 'type', top: 5, graph: 'bars' },
  ]
  return Promise.all(queries.map(async (query) => {
    const chart = await breakdown(query, async () => rows)
    if ('error' in chart) throw new Error(chart.error)
    // Keep everyone tied for the last spot when the full tie fits in the renderer.
    if (chart.cutoffTie && query.top) {
      const { count, categories } = chart.cutoffTie
      const size = chart.series[0].counts.filter(n => n > count).length + categories
      if (size <= 12) {
        const expanded = await breakdown({ ...query, top: size }, async () => rows)
        if (!('error' in expanded)) return { ...expanded, title: 'Most common full types' }
      }
    }
    return chart
  }))
}

async function breakdown({ dimension, categories, cohorts = [{}], top, bottom, includeZero, anyOf, graph, offset = 0 }: Query, load: typeof population): Promise<AnalyticsChart | { error: string }> {
  if (new Set(cohorts.map(cohortLabel)).size !== cohorts.length) return { error: 'Choose distinct groups.' }
  if (offset && !top && !bottom) return { error: 'Specify top or bottom as the range size with offset.' }
  if (includeZero && !bottom) return { error: 'Use bottom to include zero counts.' }
  if (bottom && (top || categories || dimension === 'match')) return { error: 'Use bottom alone for least common categories.' }
  if (dimension === 'match') {
    if (categories || top) return { error: 'Use anyOf for matching profiles.' }
    const match = await matchingChart(cohorts, anyOf ?? [])
    if ('error' in match) return match
    return { ...match, graph: cohorts.length > 1 ? 'bars' : graph ?? 'donut' }
  }
  if (anyOf) return { error: 'Use dimension match with anyOf.' }
  if (categories && top) return { error: 'Choose either specific categories or a top count.' }
  const domain = categoriesOf(dimension)
  const labels: string[] = []
  for (const item of categories ?? []) {
    const label = domain.get(normalizeCode(item))
    if (!label) return { error: 'Invalid category for ' + dimension + ': ' + item }
    if (!labels.includes(label)) labels.push(label)
  }
  const groups = await Promise.all(cohorts.map(async (q) => countsFor(q, dimension, await load(q))))
  const missing = groups.find((g) => !g.total)
  if (missing) return { error: 'No listed people match ' + missing.label + '. A percentage would be undefined.' }
  const ranked = !categories && (!!bottom || !!top || ['type','pair','stack'].includes(dimension))
  let title: string = titles[dimension]
  let ranks: number[] | undefined
  let startTie: AnalyticsChart['startTie']
  let cutoffTie: AnalyticsChart['cutoffTie']
  if (!categories) {
    const keys = includeZero ? await possibleCategories(cohorts, dimension) : new Set(domain.values())
    const count = (key: string) => groups.reduce((n, g) => n + (g.counts.get(key) ?? 0), 0)
    const direction = bottom ? 1 : -1
    const ordered = [...keys].sort((a, b) => direction * (count(a) - count(b)) || a.localeCompare(b))
    if (ranked) {
      const eligible = ordered.filter((v) => includeZero || count(v) > 0)
      if (offset >= eligible.length) return { error: 'Only ' + eligible.length + ' categories are available for this ranking.' }
      labels.push(...eligible.slice(offset, offset + (bottom ?? top ?? 8)))
      // Positions page alphabetically through ties. Equal counts share the first rank.
      if (!bottom) ranks = labels.map(label => eligible.findIndex(key => count(key) === count(label)) + 1)
      if (offset && count(eligible[offset - 1]) === count(labels[0])) {
        const first = count(labels[0])
        startTie = { count: first, categories: eligible.filter((v) => count(v) === first).length }
      }
      const cutoff = count(labels[labels.length - 1])
      if (eligible.length > offset + labels.length && count(eligible[offset + labels.length]) === cutoff) {
        cutoffTie = { count: cutoff, categories: eligible.filter((v) => count(v) === cutoff).length }
      }
      title = offset
        ? (bottom ? 'Least common' : 'Most common') + ' · ' + (offset + 1) + '–' + (offset + labels.length) + ' · ' + title
        : bottom ? 'Least common · ' + title : 'Top ' + labels.length + ' · ' + title
    } else labels.push(...ordered)
  }
  return {
    graph: groups.length > 1 ? 'bars' : graph ?? (ranked || labels.length > 5 ? 'bars' : dimension === 'family' ? 'donut' : 'columns'),
    ...(offset ? { offset } : {}),
    ...(ranks && { ranks }),
    ...(startTie && { startTie }),
    dimension, title, ranked: ranked && !bottom, labels,
    ...(cutoffTie && { cutoffTie }),
    series: groups.map(({ label, total, counts }) => ({ label, total, counts: labels.map((v) => counts.get(v) ?? 0) })),
  }
}
