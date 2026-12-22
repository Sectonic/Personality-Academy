import { mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { respond, type SourceReference } from '../src/server/agent'
import { conversation, type ChatEvent } from '../src/server/turn'
import { chatMode, flashModel } from '../src/server/provider'
import { costMeter } from '../src/server/guards'
import { db } from '../src/server/db'
import type { AgentVisual } from '../src/contracts'
import { judgeCase, judgeModelName, type JudgeVerdict } from './judge'
import { runDeterministicChecks, type CapturedTurn } from './mastery-checks'
import { validateSuite } from './schema'
import { CATEGORIES, suite, type EvalCase } from './suite'

type Mode = 'in-process' | 'http'

type Options = {
  mode: Mode
  baseUrl: string
  concurrency: number
  category?: string
  id?: string
  limit?: number
  judgeModel?: string
  dryRun: boolean
}

type CaseResult = {
  id: string
  category: string
  difficulty: string
  pass: boolean
  deterministic: { errors: string[]; notes: string[] }
  judge?: JudgeVerdict
  turns: CapturedTurn[]
  error?: string
}

const here = dirname(fileURLToPath(import.meta.url))

function parseArgs(argv: string[]): Options {
  const options: Options = { mode: 'in-process', baseUrl: 'https://personality.academy', concurrency: 8, dryRun: false }
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    const next = () => argv[++i]
    if (arg === '--mode') {
      const mode = next()
      if (mode !== 'in-process' && mode !== 'http') throw Error('Use --mode in-process or --mode http')
      options.mode = mode
    } else if (arg === '--base-url') options.baseUrl = next().replace(/\/$/, '')
    else if (arg === '--concurrency') options.concurrency = Math.max(1, Number(next()) || 8)
    else if (arg === '--category') options.category = next()
    else if (arg === '--id') options.id = next()
    else if (arg === '--limit') options.limit = Math.max(1, Number(next()) || 1)
    else if (arg === '--judge-model') options.judgeModel = next()
    else if (arg === '--dry-run') options.dryRun = true
    else if (arg === '--help') {
      console.log(`Usage: bun evals/run.ts [--mode in-process|http] [--base-url URL] [--concurrency n] [--category name] [--id caseId] [--limit n] [--judge-model model] [--dry-run]`)
      process.exit(0)
    } else throw Error('Unknown argument: ' + arg)
  }
  return options
}

function selectedCases(options: Options) {
  let cases = suite
  if (options.category) {
    if (!CATEGORIES.includes(options.category as (typeof CATEGORIES)[number])) throw Error('Unknown category ' + options.category)
    cases = cases.filter((c) => c.category === options.category)
  }
  if (options.id) {
    cases = cases.filter((c) => c.id === options.id)
    if (!cases.length) throw Error('Unknown case id ' + options.id)
  }
  if (options.limit) cases = cases.slice(0, options.limit)
  return cases
}

function present(name: string) {
  return !!process.env[name]?.trim()
}

async function sleep(ms: number) {
  await new Promise((resolve) => setTimeout(resolve, ms))
}

async function withRetry<T>(label: string, work: () => Promise<T>, attempts = 5): Promise<T> {
  let last: unknown
  for (let i = 0; i < attempts; i++) {
    try {
      return await work()
    } catch (error) {
      last = error
      const status = error && typeof error === 'object' && 'status' in error ? Number(error.status) : 0
      const retryable = status === 429 || status >= 500 || /429|5\d\d|temporar|timeout|ECONNRESET/i.test(String(error))
      if (!retryable || i === attempts - 1) break
      await sleep(1000 * 2 ** i)
    }
  }
  throw last instanceof Error ? last : Error(label + ' failed')
}

function cookieHeader(response: Response, previous = '') {
  const jar = new Map(
    previous
      .split(';')
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const eq = part.indexOf('=')
        return [part.slice(0, eq), part.slice(eq + 1)] as const
      }),
  )
  const cookies = typeof response.headers.getSetCookie === 'function' ? response.headers.getSetCookie() : []
  for (const cookie of cookies) {
    const pair = cookie.split(';', 1)[0]
    const eq = pair.indexOf('=')
    if (eq > 0) jar.set(pair.slice(0, eq), pair.slice(eq + 1))
  }
  return [...jar.entries()].map(([k, v]) => k + '=' + v).join('; ')
}

async function playHttp(scenario: EvalCase, baseUrl: string): Promise<CapturedTurn[]> {
  const origin = new URL(baseUrl).origin
  let cookies = ''
  await withRetry('usage', async () => {
    const response = await fetch(origin + '/api/usage', {
      headers: { Origin: origin, Cookie: cookies },
      signal: AbortSignal.timeout(30_000),
    })
    cookies = cookieHeader(response, cookies)
    if (!response.ok) throw Object.assign(Error('Usage HTTP ' + response.status), { status: response.status })
    return response
  })
  const threadId = crypto.randomUUID()
  const messages: { role: 'user' | 'assistant'; content: string }[] = []
  const turns: CapturedTurn[] = []
  for (const question of scenario.turns) {
    messages.push({ role: 'user', content: question })
    const body = conversation.parse({ threadId, messages })
    const run = crypto.randomUUID()
    const response = await withRetry('chat', async () => {
      const result = await fetch(origin + '/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: origin,
          Cookie: cookies,
          'X-PA-Run': run,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(180_000),
      })
      cookies = cookieHeader(result, cookies)
      if (result.status === 401) {
        const renew = await fetch(origin + '/api/usage', { headers: { Origin: origin, Cookie: cookies } })
        cookies = cookieHeader(renew, cookies)
        throw Object.assign(Error('Chat session expired'), { status: 401 })
      }
      if (!result.ok) throw Object.assign(Error('Chat HTTP ' + result.status), { status: result.status })
      return result
    })
    const raw = await response.text()
    const events = raw
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as ChatEvent)
    const text = events.map((event) => ('text' in event ? event.text : '')).join('')
    const visuals = events.flatMap((event) => ('visual' in event ? [event.visual] : []))
    const steps = events.slice().reverse().find((event) => 'steps' in event)?.steps ?? []
    const ok = events.some((event) => 'done' in event) && !events.some((event) => 'error' in event) && !!(text.trim() || visuals.length)
    turns.push({ question, text, tools: steps, visuals, recalled: 0, sources: [], ok, error: ok ? undefined : 'HTTP turn failed' })
    if (!ok) break
    messages.push({ role: 'assistant', content: text.slice(0, 3200) || 'The previous reply had no text.' })
  }
  return turns
}

async function playInProcess(scenario: EvalCase): Promise<CapturedTurn[]> {
  const messages: { role: 'user' | 'assistant'; content: string }[] = []
  const threadId = crypto.randomUUID()
  const visitor = crypto.randomUUID()
  const turns: CapturedTurn[] = []
  for (const question of scenario.turns) {
    messages.push({ role: 'user', content: question })
    const body = conversation.parse({ threadId, messages })
    const meter = costMeter()
    const run = crypto.randomUUID()
    const sources: SourceReference[] = []
    let recalled = 0
    const stream = respond(
      body,
      AbortSignal.timeout(180_000),
      async (reply) => {
        recalled = (reply.recallKeys?.length ?? 0) / 2
      },
      { visitor, network: visitor, run, meter, onSource: (hit) => sources.push(hit) },
    )
    const events: ChatEvent[] = (await new Response(stream).text())
      .trim()
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line) as ChatEvent)
    const text = events.map((event) => ('text' in event ? event.text : '')).join('')
    const visuals: AgentVisual[] = events.flatMap((event) => ('visual' in event ? [event.visual] : []))
    const steps = events.slice().reverse().find((event) => 'steps' in event)?.steps ?? []
    const ok = events.some((event) => 'done' in event) && !events.some((event) => 'error' in event) && !!(text.trim() || visuals.length)
    turns.push({
      question,
      text,
      tools: steps,
      visuals,
      recalled,
      sources,
      ok,
      error: ok
        ? undefined
        : events.flatMap((event) => ('error' in event ? [event.error] : []))[0] ?? 'In-process turn failed',
    })
    if (!ok) break
    messages.push({
      role: 'assistant',
      content: (text.slice(0, 3200) || 'The previous reply had no text.') + (visuals.length ? '\nDisplayed: ' + JSON.stringify(visuals.map((v) => v.kind)) : ''),
    })
  }
  return turns
}

function reportMarkdown(stamp: string, results: CaseResult[], options: Options) {
  const passed = results.filter((r) => r.pass).length
  const rate = results.length ? ((passed / results.length) * 100).toFixed(1) : '0.0'
  const byCat = CATEGORIES.map((category) => {
    const rows = results.filter((r) => r.category === category)
    if (!rows.length) return
    const ok = rows.filter((r) => r.pass).length
    return `| ${category} | ${ok}/${rows.length} | ${((ok / rows.length) * 100).toFixed(1)}% |`
  }).filter(Boolean)
  const failures = results.filter((r) => !r.pass)
  return [
    `# OPS mastery eval ${stamp}`,
    '',
    `- Mode: ${options.mode}${options.mode === 'http' ? ' @ ' + options.baseUrl : ''}`,
    `- Judge: ${judgeModelName(options.judgeModel)}`,
    `- Agent model: ${flashModel}`,
    `- Pass rate: **${passed}/${results.length} (${rate}%)**`,
    '',
    '| Category | Pass | Rate |',
    '| --- | --- | --- |',
    ...byCat,
    '',
    failures.length ? '## Failures' : '## Failures\n\nNone.',
    ...failures.flatMap((fail) => [
      `### ${fail.id} (${fail.category}, ${fail.difficulty})`,
      fail.error ? `- Error: ${fail.error}` : '',
      fail.deterministic.errors.length ? `- Deterministic: ${fail.deterministic.errors.join('; ')}` : '',
      fail.judge ? `- Judge: ${fail.judge.summary}` : '',
      fail.judge?.hallucinations.length ? `- Hallucinations: ${fail.judge.hallucinations.join('; ')}` : '',
      ...(fail.judge?.criteriaResults.filter((c) => !c.passed).map((c) => `- Failed criterion: ${c.criterion} — ${c.note}`) ?? []),
      '',
      ...fail.turns.map((turn, i) => `Turn ${i + 1} Q: ${turn.question}\n\n${turn.text || '(empty)'}\n`),
    ]),
  ]
    .filter((line) => line !== undefined)
    .join('\n')
}

async function runCase(scenario: EvalCase, options: Options): Promise<CaseResult> {
  try {
    const turns = options.mode === 'http' ? await playHttp(scenario, options.baseUrl) : await playInProcess(scenario)
    const deterministic = runDeterministicChecks(scenario.deterministicChecks, turns)
    const judge = await withRetry('judge', () => judgeCase(scenario, turns, { model: options.judgeModel }))
    const pass = deterministic.errors.length === 0 && judge.pass && judge.hallucinations.length === 0
    return { id: scenario.id, category: scenario.category, difficulty: scenario.difficulty, pass, deterministic, judge, turns }
  } catch (error) {
    return {
      id: scenario.id,
      category: scenario.category,
      difficulty: scenario.difficulty,
      pass: false,
      deterministic: { errors: ['Run failed'], notes: [] },
      turns: [],
      error: error instanceof Error ? error.message : 'Run failed',
    }
  }
}

export async function runMastery(argv = process.argv.slice(2)) {
  const options = parseArgs(argv)
  const schemaErrors = validateSuite()
  if (schemaErrors.length) {
    for (const error of schemaErrors) console.error(error)
    throw Error('Dataset schema validation failed')
  }
  const cases = selectedCases(options)
  console.log(`Loaded ${suite.length} cases across ${CATEGORIES.length} categories; running ${cases.length}.`)
  if (options.dryRun) {
    console.log('Dry run: schema and deterministic check definitions are valid. No APIs called.')
    console.log(
      JSON.stringify({
        gemini: present('GEMINI_API_KEY'),
        supermemory: present('PA_SUPERMEMORY_READ_KEY') || present('SUPERMEMORY_API_KEY'),
        database: present('DATABASE_URL'),
      }),
    )
    return
  }
  if (options.mode === 'in-process') {
    if (chatMode() !== 'gemini') throw Error('In-process mode needs GEMINI_API_KEY')
    if (!present('DATABASE_URL')) throw Error('In-process mode needs DATABASE_URL')
  }
  if (!present('GEMINI_API_KEY')) throw Error('Judge needs GEMINI_API_KEY')

  const results: CaseResult[] = []
  const queue = cases.values()
  async function worker() {
    for (const scenario of queue) {
      const result = await runCase(scenario, options)
      results.push(result)
      console.log(result.pass ? 'PASS' : 'FAIL', result.id, result.judge?.summary ?? result.error ?? '')
    }
  }
  try {
    await Promise.all(Array.from({ length: Math.min(options.concurrency, cases.length) }, worker))
  } finally {
    if (options.mode === 'in-process') await db().end().catch(() => undefined)
  }
  results.sort((a, b) => a.id.localeCompare(b.id))
  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const dir = join(here, 'results')
  await mkdir(dir, { recursive: true })
  const payload = {
    stamp,
    mode: options.mode,
    baseUrl: options.mode === 'http' ? options.baseUrl : undefined,
    judgeModel: judgeModelName(options.judgeModel),
    total: results.length,
    passed: results.filter((r) => r.pass).length,
    results,
  }
  await writeFile(join(dir, stamp + '.json'), JSON.stringify(payload, null, 2))
  await writeFile(join(dir, stamp + '.md'), reportMarkdown(stamp, results, options))
  const rate = results.length ? results.filter((r) => r.pass).length / results.length : 0
  console.log(`Pass rate ${(rate * 100).toFixed(1)}% (${payload.passed}/${payload.total})`)
  console.log('Wrote', join(dir, stamp + '.json'))
  if (rate < 1) process.exitCode = 1
}

await runMastery()
