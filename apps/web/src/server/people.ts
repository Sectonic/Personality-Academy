import { portraitUrls } from './portrait'
import { z } from 'zod'
import { functions, modalities, parseType } from '../codec'
import { COINS, TYPES, matchesOf } from '../coins'
import type { CoinId, Selection } from '../coins'
import type { Page, Profile, Search } from '../contracts'
import { meets, termOf } from '../people-filter'
import { codeOf } from '../ops'
import { roster } from '../type-claims'
import type { Listed, Roster } from '../type-claims'
import { db } from './db'

export const filters = z
  .object({
    coins: z
      .array(z.enum(['N', 'S', 'T', 'F', 'Oi', 'Oe', 'Di', 'De', 'Observer', 'Decider']))
      .min(1)
      .max(5)
      .optional()
      .describe('All required Savior coins. Observer or Decider refers to the lead.'),
    name: z.string().trim().min(1).max(100).optional(),
    family: z
      .enum(['NF', 'NT', 'SF', 'ST'])
      .optional()
      .describe('Savior letters, observer then decider, either function order'),
    savior: z.enum(functions).optional().describe('Function in either Savior position'),
    lastAnimal: z.enum(['P', 'B', 'C', 'S']).optional(),
    first: z.enum(functions).optional(),
    second: z.enum(functions).optional(),
    mod: z.enum(modalities).optional().describe('Modality prefix. Include both letters when specified, e.g. FF.'),
    animals: z
      .string()
      .trim()
      .regex(/^(?:[CPBS]{1,4}|[CPBS]{2}\/ ?[CPBS](?:[CPBS]|\([CPBS]\))?|[CPBS]{3}\([CPBS]\))$/i)
      .transform((value) => value.toUpperCase().replace(/[/() ]/g, ''))
      .optional()
      .describe('Animal order or prefix, e.g. CP, CPSB or CP/S(B)'),
    social: z
      .number()
      .int()
      .min(1)
      .max(4)
      .optional()
      .describe('Optional extra filter, separate from the 512 code. Omit unless requested.'),
  })
  .strict()
// The Type Chart's ten coins, which Type Search used to send. Kept out of `filters`, which the agent's tools use.
const coin = (options: readonly string[]) => z.enum(options).optional()
const selection = z.object(Object.fromEntries(COINS.map(({ id, options }) => [id, coin(options)])) as Record<CoinId, ReturnType<typeof coin>>).strict()
// `recent` lists people in the archive's own order instead of by name.
const condition = z.object({ anyOf: z.array(z.string().max(40).refine((text) => !!termOf(text))).min(1).max(16), not: z.boolean().optional() }).strict()
export const pagination = z.object({ query: filters.extend({ match: z.array(condition).max(24).optional() }), selection: selection.default({}), offset: z.number().int().min(0).max(100000).default(0), recent: z.boolean().default(false) })
type Row = Pick<Profile, 'id' | 'name' | 'links' | 'code'> & {
  portrait_key: string | null
  image: string | null
  social: number | null
  total: number
}

// Who meets the conditions is worked out over the 512 types, once for each Social Type and once for none,
// so the database holds no rules of its own.
function matching(match: NonNullable<Search['match']>) {
  const sql = db()
  const codes = ([null, 1, 2, 3, 4] as const).map((social) => TYPES.filter((t) => meets(match, t, social)).map(codeOf))
  if (codes.every((list) => list.length === codes[0].length && list.every((code, i) => code === codes[0][i]))) return sql`and t.code = any(${codes[0]}::text[])`
  return sql`and case coalesce(p.social,0) when 1 then t.code = any(${codes[1]}::text[]) when 2 then t.code = any(${codes[2]}::text[])
    when 3 then t.code = any(${codes[3]}::text[]) when 4 then t.code = any(${codes[4]}::text[]) else t.code = any(${codes[0]}::text[]) end`
}

// Both search results and statistics count exactly the same directory rows.
export function conditions(query: Search) {
  const sql = db()
  const coins = (query.coins ?? []).reduce(
    (where, coin) => {
      if (coin === 'Observer' || coin === 'Decider')
        return sql`${where} and left(t.lead,1) = any(${coin === 'Observer' ? ['N', 'S'] : ['T', 'F']}::text[])`
      const choices =
        coin.length === 1
          ? [coin + 'i', coin + 'e']
          : (coin[0] === 'D' ? ['T', 'F'] : ['S', 'N']).map((letter) => letter + coin[1])
      return sql`${where} and (t.lead in ${sql(choices)} or t.support in ${sql(choices)})`
    },
    sql``,
  )
  return sql`
      ${query.match?.length ? matching(query.match) : sql``}
      ${coins}
      ${query.family ? sql`and (left(t.lead,1) || left(t.support,1)) in (${query.family}, ${query.family[1] + query.family[0]})` : sql``}
      ${query.savior ? sql`and ${query.savior} in (t.lead,t.support)` : sql``}
      ${query.lastAnimal ? sql`and right(t.animals,1)=${query.lastAnimal}` : sql``}
      ${query.first ? sql`and t.lead=${query.first}` : sql``}
      ${query.second ? sql`and t.support=${query.second}` : sql``}
      ${query.mod ? sql`and t.modality=${query.mod}` : sql``}
      ${query.animals ? sql`and t.animals like ${query.animals + '%'}` : sql``}
      ${query.social ? sql`and p.social=${query.social}` : sql``}`
}

// Everyone listed, to check the types a reply gives. Read again every few minutes, since an import can change it.
let everyone: { until: number; people: Promise<Roster> } | undefined
export function directory(): Promise<Roster> {
  if (!everyone || everyone.until < Date.now()) {
    const people = (async () => roster(await db()<Listed[]>`select name, type_code as code, social from person where listed`))()
    everyone = { until: Date.now() + 5 * 60_000, people }
    people.catch(() => (everyone = undefined))
  }
  return everyone.people
}

export function previewPeople(query: Search) {
  return search(query, 0, 4)
}

export async function search(query: Search, offset = 0, pageSize: 4 | 12 = 12, recent = false, selection: Selection = {}): Promise<Page> {
  const sql = db()
  const codes = Object.keys(selection).length ? matchesOf(selection).map(codeOf) : null
  const rows = await sql<Row[]>`
    with matches as (
      select p.id, p.name, p.archive_page, p.image, case when p.portrait_source=p.image then p.portrait_key end as portrait_key, p.social, p.links, t.code,
        lower(unaccent(p.name)) as label, lower(unaccent(${query.name ?? ''}::text)) as term
      from person p join ops_type t on p.type_code=t.code
      where p.listed
      ${conditions(query)}
      ${codes ? sql`and t.code = any(${codes}::text[])` : sql``}
    )
    select *, count(*) over()::int as total from matches
    where strpos(label,term)>0
    order by ${recent ? sql`archive_page, id` : sql`(label=term) desc, starts_with(label,term) desc,
      (name in ('Will Smith','Keanu Reeves','Kristen Stewart','Ryan Gosling')) desc,label,id`}
    limit ${pageSize} offset ${offset}`
  // A page past the end has no rows to carry the count.
  const total: number = rows[0]?.total ?? (offset ? (await search(query, 0, 4, recent, selection)).total : 0)
  const people = rows.map(({ id, name, image, portrait_key, code, social, links }) => ({
    id,
    name,
    code,
    source: 'OPS Celebrity Archive',
    type: parseType(code + (social ? ' #' + social : '')),
    ...portraitUrls(image, portrait_key),
    links: [...links, { name: 'OPS Celebrity Archive', url: 'https://www.objectivepersonality.com/celebrity-archive' }],
  }))
  return { query, total, people, next: offset + people.length < total ? offset + people.length : null }
}
