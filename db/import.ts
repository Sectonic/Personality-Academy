import { refreshTraitCounts } from './trait-counts'
import { readFile } from 'node:fs/promises'
import { z } from 'zod'
import { allTypes, parseType } from '../src/codec'
import { codeOf } from '../src/ops'
import { db } from '../src/server/db'

const path = process.argv[2]
if (!path) throw Error('Pass path to complete OPS scan JSON')
const scan = z
  .array(
    z.object({
      id: z.uuid(),
      text: z.string(),
      page: z.number().int().positive(),
      image: z
        .string()
        .regex(/^[\w.~%-]+$/)
        .nullable(),
      links: z.array(z.string()),
    }),
  )
  .min(1268)
  .parse(JSON.parse(await readFile(path, 'utf8')))
if (new Set(scan.map((x) => x.id)).size !== scan.length) throw Error('Duplicate archive IDs')
const records = scan.map((row) => {
  const [code, ...lines] = row.text.split(/\n+/)
  const type = parseType(code)
  const name = lines.join(' ').trim()
  if (!type || !name) throw Error('Check archive entry ' + row.text)
  const links = row.links.filter((url) => url.startsWith('https://')).map((url) => ({ name: new URL(url).hostname, url }))
  return { archive_id: row.id, name, type_code: codeOf(type), social: type.social, image: row.image, links, archive_page: row.page }
})
const sql = db()
try {
  await sql.begin(async (tx) => {
    await tx.unsafe(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'))
    const codes = [...allTypes().values()].map((t) => ({
      code: codeOf(t),
      modality: t.mod,
      lead: t.saviors[0],
      support: t.saviors[1],
      animals: t.order,
    }))
    await tx`insert into ops_type ${tx(codes)} on conflict (code) do nothing`
    await tx`update person set listed=false`
    await tx`insert into person ${tx(records)} on conflict (archive_id) do update set name=excluded.name,type_code=excluded.type_code,social=excluded.social,image=excluded.image,links=excluded.links,archive_page=excluded.archive_page,listed=true`
  })
  await refreshTraitCounts()
  console.log(await sql`select count(*) as people,count(social) as socials,count(image) as photos from person where listed`)
} finally {
  await sql.end()
}
