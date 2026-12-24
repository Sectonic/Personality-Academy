import { portraitUrls } from './portrait'
import { z } from 'zod'
import { functions, modalities, parseType } from '../codec'
import { COINS, matchesOf } from '../coins'
import type { CoinId, Selection } from '../coins'
import type { Page, Profile, Search } from '../contracts'
import { wanted } from '../entry'
import { resolve } from '../type-query'
import type { Wanted } from '../type-query'
import { codeOf } from '../ops'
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
// `wishes` are the filters Type Search read from a query.
export const pagination = z.object({ query: filters, selection: selection.default({}), wishes: z.array(wanted).max(24).default([]), offset: z.number().int().min(0).max(100000).default(0), recent: z.boolean().default(false) })
type Row = Pick<Profile, 'id' | 'name' | 'links' | 'code'> & {
  portrait_key: string | null
  image: string | null
  social: number | null
  total: number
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

export function previewPeople(query: Search) {
  return search(query, 0, 4)
}

export async function search(query: Search, offset = 0, pageSize: 4 | 12 = 12, recent = false, selection: Selection = {}, wishes: readonly Wanted[] = []): Promise<Page> {
  const sql = db()
  const asked = wishes.length ? resolve(wishes) : null
  const codes = asked ? asked.types.map(codeOf) : Object.keys(selection).length ? matchesOf(selection).map(codeOf) : null
  const rows = await sql<Row[]>`
    with matches as (
      select p.id, p.name, p.archive_page, p.image, case when p.portrait_source=p.image then p.portrait_key end as portrait_key, p.social, p.links, t.code,
        lower(unaccent(p.name)) as label, lower(unaccent(${query.name ?? ''}::text)) as term
      from person p join ops_type t on p.type_code=t.code
      where p.listed
      ${conditions(query)}
      ${codes ? sql`and t.code = any(${codes}::text[])` : sql``}
      ${asked?.social.length ? sql`and p.social = any(${asked.social}::int[])` : sql``}
    )
    select *, count(*) over()::int as total from matches
    where strpos(label,term)>0
    order by ${recent ? sql`archive_page, id` : sql`(label=term) desc, starts_with(label,term) desc,
      (name in ('Will Smith','Keanu Reeves','Kristen Stewart','Ryan Gosling')) desc,label,id`}
    limit ${pageSize} offset ${offset}`
  // A page past the end has no rows to carry the count.
  const total: number = rows[0]?.total ?? (offset ? (await search(query, 0, 4, recent, selection, wishes)).total : 0)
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
