import { vocabulary, type Term } from './sm-vocabulary'
import { sample } from './sm-pilot'
import { createHash } from 'node:crypto'
import { homedir } from 'node:os'
import { readFile, appendFile, open, unlink } from 'node:fs/promises'
import { db } from '../src/server/db'
import { endpoint } from '../src/server/supermemory'

const home = homedir() + '/.config/personality-academy/'
const key = (await readFile(home + 'write-v2.key', 'utf8')).trim()
const sql = db()
const terms = await sql<
  Term[]
>`select title,array_to_string(body,' ') definition from ops_source where kind='glossary' order by title`
const dir = '.review.local/'
const plan: { id: string; kind: string; title: string; section: string }[] = JSON.parse(
  await readFile(dir + 'sm-plan.json', 'utf8'),
)
const pilot = process.argv[2] === '--pilot'
const limit = Number(pilot ? plan.length : process.argv[2] || plan.length)
const context = (await readFile('docs/ops-memory.md', 'utf8')).split('```text')[1].split('```')[0].trim()
const settings = await fetch(endpoint, { headers: { Authorization: 'Bearer ' + key }, redirect: 'error' })
if (!settings.ok || (await settings.json()).supportingContext !== context)
  throw Error('Verify namespace extraction instructions before importing')
const selected = plan.flatMap((item, i) => (i < limit && (!pilot || sample.has(item.title)) ? [i] : []))
if (pilot && selected.length !== 18) throw Error('Unexpected pilot selection ' + selected.length)
if (!Number.isInteger(limit) || limit < 1 || limit > plan.length) throw Error('Invalid document limit')
const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const lock = dir + 'sm-import.lock'
const file = await open(lock, 'wx', 0o600)
await file.writeFile(String(process.pid))
await file.close()
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const log = (msg: string) => console.log(new Date().toISOString(), msg)
type Doc = {
  id?: string
  status?: string
  metadata?: { fingerprint?: string }
  system?: { status?: string; dreamingStatus?: string }
}
async function get(id: string): Promise<Doc | null> {
  for (let i = 0; i < 6; i++) {
    const r = await fetch(endpoint + '/document/' + id, {
      headers: { Authorization: 'Bearer ' + key },
      redirect: 'error',
      signal: AbortSignal.timeout(30000),
    }).catch(() => null)
    if (r?.status === 404) return null
    if (r?.ok) return (await r.json()) as Doc
    if (r && r.status !== 429 && r.status < 500) throw Error('Document read HTTP ' + r.status)
    await sleep(1000 * Math.max(2 ** i, Number(r?.headers.get('retry-after') || 0)))
  }
  throw Error('Document read retries exhausted')
}
const waiting = new Set<string>()
async function check(id: string) {
  const doc = await get(id)
  const status = doc?.system?.status
  if (status === 'failed') throw Error('Processing failed for ' + id)
  if (status === 'done') waiting.delete(id)
}
async function drain(max: number) {
  for (let i = 0; waiting.size > max; i++) {
    if (i >= 100) throw Error('Processing timeout, resume after checking status')
    for (const id of waiting) await check(id)
    if (waiting.size > max) await sleep(5000)
  }
}
async function upload(index: number) {
  const item = plan[index]
  const [row] = await sql<
    { body: string[]; title: string }[]
  >`select body,title from ops_source where id=${item.id} and kind=${item.kind}`
  if (!row || row.title !== item.title) throw Error('Plan changed at ' + index)
  const content = ['# Objective Personality — ' + item.section + ' — ' + item.title, '', ...row.body].join('\n')
  const id = 'pa-' + item.kind + '-' + sha(item.id).slice(0, 32)
  const fingerprint = sha(content)
  const existing = await get(id)
  if (existing && existing.metadata?.fingerprint !== fingerprint)
    throw Error('Source changed, refusing to append ' + id)
  if (!existing) {
    const body = {
      id,
      content,
      taskType: 'memory',
      supportingContext: vocabulary(item.title, row.body.join(' '), terms),
      metadata: {
        sourceId: item.id,
        kind: item.kind,
        title: item.title,
        section: item.section,
        sequence: index + 1,
        fingerprint,
      },
    }
    // Reusing an ID can append text. Never blindly retry an uncertain POST.
    const res = await fetch(endpoint + '/document', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      redirect: 'error',
      signal: AbortSignal.timeout(60000),
    })
    if (!res.ok) throw Error('Upload HTTP ' + res.status + ' for ' + id)
    const reply = (await res.json()) as Doc
    if (reply.id !== id || reply.status === 'failed') throw Error('Unexpected upload receipt for ' + id)
  }
  if (existing?.system?.status !== 'done') waiting.add(id)
  await appendFile(
    dir + 'sm-v2-receipts.jsonl',
    JSON.stringify({ id, index: index + 1, fingerprint, existing: !!existing }) + '\n',
    { mode: 0o600 },
  )
  log([index + 1, item.kind, item.section, existing ? 'present' : 'accepted'].join(' '))
}
try {
  for (const [position, i] of selected.entries()) {
    if (position && plan[selected[position - 1]].kind !== plan[i].kind) {
      await drain(0)
      log(plan[selected[position - 1]].kind + ' indexed')
    }
    if (waiting.size >= 12) await drain(8)
    await upload(i)
    if (i + 1 < limit) await sleep(1000)
  }
  await drain(0)
  log('Indexed ' + selected.length + ' documents')
} finally {
  await sql.end()
  await unlink(lock)
}
