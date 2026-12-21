#!/usr/bin/env bun
import { parseArgs } from 'node:util'

const help = `Use OPS evidence before making typing claims. Search for concepts, check
definitions in the glossary, then read surrounding lines and cite source IDs.
  ops-kb search <query> [--limit N] [--kind library|glossary|ebook]
  ops-kb glossary <term> [--limit N]
  ops-kb passage <source_id> [--start N] [--end N]
Use --json with any command. Lines are 1-based, inclusive, up to 60.
Set OPS_SESSION_TOKEN. OPS_API_URL defaults to http://localhost:3210.`

export function parse(args: string[]) {
  const [command, ...rest] = args
  if (command !== 'search' && command !== 'glossary' && command !== 'passage') throw Error('Unknown command')
  const string = { type: 'string' } as const
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      json: { type: 'boolean' },
      ...(command === 'passage' ? { start: string, end: string } : { limit: string }),
      ...(command === 'search' ? { kind: string } : {}),
    },
  })
  const input = positionals.join(' ').trim()
  if (!input) throw Error('Missing input')
  const body: Record<string, string | number> = {
    [command === 'search' ? 'query' : command === 'glossary' ? 'term' : 'sourceId']: input,
  }
  for (const [name, value] of Object.entries(values)) {
    if (typeof value !== 'string') continue
    if (name === 'kind') {
      if (!['library', 'glossary', 'ebook'].includes(value)) throw Error('Invalid kind')
      body.kind = value
    } else {
      if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw Error('Invalid number')
      body[name] = Number(value)
    }
  }
  return { command, body, json: values.json }
}

type Hit = {
  title: string
  source_id: string
  start?: number
  end?: number
  snippet?: string
  lines?: string[]
}
function format(hit: Hit) {
  const range = hit.start ? ` (lines ${hit.start}–${hit.end})` : ''
  return `${hit.title} [${hit.source_id}]${range}\n${hit.snippet ?? hit.lines?.join('\n')}`
}

async function main(args: string[]) {
  if (args.includes('--help') || args.includes('-h')) return console.log(help)
  const { command, body, json } = parse(args)
  const { OPS_API_URL: url = 'http://localhost:3210', OPS_SESSION_TOKEN: token } = process.env
  if (!url || !token) throw Error('Set OPS_SESSION_TOKEN. OPS_API_URL defaults to http://localhost:3210')
  const response = await fetch(url.replace(/\/$/, '') + '/api/typing/' + command, {
    method: 'POST',
    redirect: 'error',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    console.error('OPS request failed (HTTP ' + response.status + ')')
    process.exitCode = 1
    return
  }
  const data = (await response.json()) as Hit & { hits?: Hit[] }
  if (json) console.log(JSON.stringify(data))
  else console.log(data.hits ? data.hits.map(format).join('\n\n') || 'No matches' : format(data))
}

if (import.meta.main)
  main(process.argv.slice(2)).catch(() => {
    console.error('Check arguments, OPS_API_URL and OPS_SESSION_TOKEN. See ops-kb --help.')
    process.exitCode = 1
  })
