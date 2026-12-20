import { parseType } from '../src/codec'
import { axes, traitRow } from '../src/server/spectra'
import { db } from '../src/server/db'

export async function directoryTraitCounts() {
  const sql = db()
  const records = await sql<{ type_code: string; n: number }[]>`
    select type_code, count(*)::int as n from person where listed group by type_code`
  if (!records.length) throw Error('No listed people')
  const groups = records.map(({ type_code }) => {
    const type = parseType(type_code)
    if (!type) throw Error('Unknown type: ' + type_code)
    return { label: type_code, matches: [type] }
  })
  const counts: Record<string, number[]> = {}
  for (const axis of axes) {
    const { left, right, points } = traitRow(axis, groups)
    counts[left] = Array(16).fill(0)
    counts[right] = Array(16).fill(0)
    points.forEach(({ leftPole, rightPole }, index) => {
      if (!leftPole || !rightPole) throw Error('Missing trait rank')
      counts[left][leftPole.bins[0]] += records[index].n
      counts[right][rightPole.bins[0]] += records[index].n
    })
  }
  return counts
}

export async function refreshTraitCounts() {
  await Bun.write(new URL('../src/trait-counts.json', import.meta.url), JSON.stringify(await directoryTraitCounts()) + '\n')
}

if (import.meta.main) {
  try {
    await refreshTraitCounts()
  } finally {
    await db().end()
  }
}
