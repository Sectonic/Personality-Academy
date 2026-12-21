import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import sharp from 'sharp'
import { readFile } from 'node:fs/promises'
import { db } from '../src/server/db'
import { portraitUrls } from '../src/server/portrait'
import { listed, keyFor, root, pool, retry, variants, sizes } from './portraits'

function required(name: string) {
  const value = process.env[name]
  if (!value) throw Error('Missing ' + name)
  return value
}

async function sync() {
  const mode = process.argv[2] ?? '--dry-run'
  if (!['--dry-run', '--apply'].includes(mode) || process.argv.length > 3) throw Error('Use --dry-run or --apply')
  const apply = mode === '--apply'
  const url = new URL(apply ? required('R2_PUBLIC_BASE_URL') : 'https://dry-run.invalid')
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash)
    throw Error('Invalid public base URL')
  const base = url.href.replace(/\/+$/, '')
  const sql = db()
  const rows = await listed()
  const objects = Array.from(new Set(rows.map((p) => p.image))).flatMap((image) =>
    variants.map((size) => ({ size, key: keyFor(image) + '/' + size + '.webp' })),
  )
  let bytes = 0
  await pool(objects, 10, async ({ key, size }) => {
    const data = await readFile(root + '/' + key)
    const info = await sharp(data).metadata()
    if (info.format !== 'webp' || !info.width || info.width > sizes[size]) throw Error('Invalid portrait ' + key)
    await sharp(data, { failOn: 'error' }).stats()
    bytes += data.length
  })
  const keys = new Set(objects.map((o) => o.key))
  for (const { image } of rows) {
    const urls = portraitUrls(image, keyFor(image), base)
    if (
      ![urls.photo, urls.thumbPhoto, urls.cardPhoto].every(
        (link) => link?.startsWith(base + '/') && keys.has(link.slice(base.length + 1)),
      )
    )
      throw Error('Missing staged variant')
  }
  console.log(JSON.stringify({ mode, listed: rows.length, localResolved: rows.length, objects: objects.length, bytes }))
  if (!apply) return
  const account = required('R2_ACCOUNT_ID')
  if (!/^[a-f0-9]{32}$/i.test(account)) throw Error('Invalid account ID')
  const Bucket = required('R2_BUCKET')
  const client = new S3Client({
    region: 'auto',
    endpoint: 'https://' + account + '.r2.cloudflarestorage.com',
    credentials: { accessKeyId: required('R2_ACCESS_KEY_ID'), secretAccessKey: required('R2_SECRET_ACCESS_KEY') },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    maxAttempts: 5,
  })
  try {
    await pool(objects, 10, async ({ key }) => {
      const Body = await readFile(root + '/' + key)
      await client.send(
        new PutObjectCommand({
          Bucket,
          Key: key,
          Body,
          ContentType: 'image/webp',
          CacheControl: 'public,max-age=31536000,immutable',
        }),
      )
      await retry(async () => {
        const response = await fetch(base + '/' + key, { redirect: 'error', signal: AbortSignal.timeout(20000) })
        if (!response.ok || !Body.equals(Buffer.from(await response.arrayBuffer())))
          throw Error('Public verification failed for ' + key)
      })
    })
  } finally {
    client.destroy()
  }
  // Only switch after every public variant matches. Reject a changed directory.
  await sql.begin(async (tx) => {
    await tx`lock table person in share row exclusive mode`
    const changes = rows.map(({ id, image }) => ({ id, image, key: keyFor(image) }))
    const updated = await tx`update person p set portrait_key=c.key,portrait_source=c.image
 from jsonb_to_recordset(${tx.json(changes)}::jsonb) as c(id integer,image text,key text)
 where p.listed and p.id=c.id and p.image=c.image returning p.id`
    const [check] = await tx`select count(*)::int as n from person where listed`
    if (updated.length !== rows.length || check.n !== rows.length) throw Error('Directory changed, rolling back')
  })
  console.log('Public URLs verified and directory updated for', rows.length, 'people')
}
try {
  await sync()
} finally {
  await db().end()
}
