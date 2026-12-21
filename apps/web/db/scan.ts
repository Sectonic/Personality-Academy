import { spawnSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const account = process.argv[2]
if (!account) throw Error('Pass your signed-in Aside profile, e.g. bun db/scan.ts u2')
const result = spawnSync('aside', ['repl', '--account', account, '--title', 'Read OPS Celebrity Archive', '--file', 'db/scan.js'], {
  encoding: 'utf8',
  maxBuffer: 8 * 1024 * 1024,
})
if (result.status !== 0) throw Error(result.stderr || 'Aside scan failed')
const line = result.stdout.split('\n').find((l) => l.startsWith('[{"id":'))
if (!line) throw Error('No complete JSON result. Check the signed-in profile.')
const records = JSON.parse(line)
if (records.length < 1268 || new Set(records.map((r: { id: string }) => r.id)).size !== records.length)
  throw Error('Incomplete or duplicate archive')
await mkdir('.review.local', { recursive: true })
const path = resolve('.review.local/ops.json')
await writeFile(path, line + '\n')
console.log('Saved', records.length, 'cards to', path)
