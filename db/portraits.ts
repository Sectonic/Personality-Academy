import { db } from '../src/server/db'
import { createHash } from 'node:crypto'
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises'
import sharp from 'sharp'
export const root = '.r2-staging'
export const sizes = { thumb: 144, card: 400, profile: 960 }
export const variants = Object.keys(sizes) as (keyof typeof sizes)[]
export const keyFor = (image: string) => 'portraits/v1/' + createHash('sha256').update(image).digest('hex').slice(0, 32)
export async function listed() {
  const rows = await db()<{ id: number; image: string }[]>`select id,image from person where listed order by id`
  if (!rows.length || rows.some((r) => !r.image || !/^[\w~-]+\.(?:jpe?g|png)$/i.test(r.image)))
    throw Error('Check listed portrait filenames')
  return rows
}
export async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let next = 0
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) await fn(items[next++])
    }),
  )
}
export async function retry<T>(fn: () => Promise<T>) {
  for (let i = 0; ; i++) {
    try {
      return await fn()
    } catch (error) {
      if (i >= 4) throw error
      await Bun.sleep(500 * 2 ** i + Math.random() * 500)
    }
  }
}
async function stage() {
  if (!['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL!).hostname))
    throw Error('Use local database')
  const rows = await listed()
  const files = [...new Set(rows.map((r) => r.image))]
  await mkdir(root + '/original', { recursive: true })
  const report = {
    listed: rows.length,
    downloaded: 0,
    skipped: 0,
    failed: 0,
    originalBytes: 0,
    optimizedBytes: 0,
    objects: 0,
  }
  sharp.concurrency(1)
  sharp.cache(false)
  let completed=0
  await pool(files, 20, async (image) => {
    try {
      const base = root + '/' + keyFor(image)
      const path = root + '/original/' + image
      await mkdir(base, { recursive: true })
      let original = await readFile(path).catch(() => null)
      if (!original) {
        original = await retry(async () => {
          const r = await fetch('https://static.wixstatic.com/media/' + image, {
            signal: AbortSignal.timeout(30000),
            redirect: 'error',
          })
          if (!r.ok) throw Error('HTTP ' + r.status)
          const b = Buffer.from(await r.arrayBuffer())
          await sharp(b, { failOn: 'error' }).stats()
          return b
        })
        await writeFile(path + '.tmp', original)
        await rename(path + '.tmp', path)
        report.downloaded++
      } else report.skipped++
      report.originalBytes += original.length
      for (const size of variants) {
        const dest = base + '/' + size + '.webp'
        if (!(await Bun.file(dest).exists())) {
          const bytes = await sharp(original)
            .rotate()
            .resize({ width: sizes[size], withoutEnlargement: true })
            .webp({ quality: size === 'thumb' ? 82 : 88, effort: 4 })
            .toBuffer()
          await writeFile(dest + '.tmp', bytes)
          await rename(dest + '.tmp', dest)
        }
        report.optimizedBytes += Bun.file(dest).size
        report.objects++
      }
    } catch (e) {
      report.failed++
      console.warn(keyFor(image), e instanceof Error ? e.message.slice(0, 90) : 'failed')
    }
    if (++completed % 100 === 0) console.log(completed, 'processed')
  })
  console.log(JSON.stringify(report))
  if (report.failed) process.exitCode = 1
}
if (import.meta.main)
  try {
    await stage()
  } finally {
    await db().end()
  }
