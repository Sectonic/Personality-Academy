import { createHash } from 'node:crypto'
import type { TransactionSql } from 'postgres'
import { db } from './db'

const individual = { chat: 10, people: 40, analytics: 20, upload: 20, reading: 60 } as const
const networkOnly = { share: 20, history: 120, polling: 360, files: 600 } as const

// One statement for both counters, sharing a fixed minute across all instances.
// Check the network first so a blocked network cannot keep creating visitor rows.
export async function rate(
  network: string,
  ...args: [lane: keyof typeof individual, visitor: string] | [lane: keyof typeof networkOnly]
) {
  const sql = db()
  const [lane, visitor] = args
  const personalMax = args.length === 1 ? undefined : individual[args[0]]
  const networkMax = args.length === 1 ? networkOnly[args[0]] : individual[args[0]] * 2.5
  const [row] = await sql`
    with shared as (
      insert into request_rate as r (scope,fingerprint,minute,hits)
        values (${lane},${network},date_trunc('minute',now()),1)
      on conflict (scope,fingerprint) do update set
        minute=excluded.minute, hits=case when r.minute=excluded.minute then r.hits+1 else 1 end
      returning minute,hits
    ), personal as (
      insert into request_rate as r (scope,fingerprint,minute,hits)
        select ${'visitor:' + lane},${visitor ?? null},minute,1 from shared
        where ${visitor !== undefined} and hits <= ${networkMax}
      on conflict (scope,fingerprint) do update set
        minute=excluded.minute, hits=case when r.minute=excluded.minute then r.hits+1 else 1 end
      returning hits
    )
    select shared.hits as network_hits, personal.hits,
      ceil(extract(epoch from shared.minute + interval '1 minute' - now()))::int as seconds
    from shared left join personal on true`
  return {
    allowed: row.network_hits <= networkMax && (personalMax === undefined || (row.hits !== null && row.hits <= personalMax)),
    seconds: Number(row.seconds),
  }
}

export function slowDown(seconds: number) {
  return Response.json(
    { error: 'Too many requests. Please try again in a minute.' },
    { status: 429, headers: { 'Retry-After': String(seconds), 'Cache-Control': 'no-store' } },
  )
}

export class AdmissionError extends Error {
  constructor(public kind: 'busy' | 'budget') {
    super(kind)
  }
}

// One reservation per full agent run including title, tools and search. Integer millionths of USD.
export const dailyMessages = 10_000
const maxDailyUsd = 300
export const reserve = 1_500_000
export function dailyBudget(raw = process.env.PA_DAILY_BUDGET_USD ?? String(maxDailyUsd)) {
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(raw)) throw Error('Invalid PA_DAILY_BUDGET_USD')
  return Math.min(maxDailyUsd * 1_000_000, Math.round(Number(raw) * 1_000_000))
}

export async function admit(tx: TransactionSql, run: string, visitor: string, network: string, day: string) {
  // Serialize just admission across instances. No network calls or generation under the lock.
  await tx`select pg_advisory_xact_lock(72872061)`
  await tx`delete from request_rate where minute < now() - interval '1 day'`
  await tx`delete from ai_spend where day < current_date - 7`
  const [row] = await tx`select
    coalesce(sum(micro_usd) filter (where day=${day}),0) as spent,
    count(*) filter (where day=${day}) as requests,
    count(*) filter (where active_until>now() and visitor=${visitor}) as personal,
    count(*) filter (where active_until>now() and fingerprint=${network}) as shared
    from ai_spend where day=${day} or active_until>now()`
  if (Number(row.personal) >= 2 || Number(row.shared) >= 4) throw new AdmissionError('busy')
  if (Number(row.spent) + reserve > dailyBudget() || Number(row.requests) >= dailyMessages) throw new AdmissionError('budget')
  await tx`insert into ai_spend(run,day,visitor,fingerprint,active_until,micro_usd)
    values(${run},${day},${visitor},${network},now()+interval '4 minutes',${reserve})`
}

// Reading a search query costs about $0.0014, far under a chat's reservation, and happens as someone
// types. All of a day's readings share one row of the same ledger, under the same budget.
const readingRun = (day: string) => createHash('md5').update('type-search:' + day).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5')
const today = () => new Date().toISOString().slice(0, 10)
export async function spare() {
  const [row] = await db()`select coalesce(sum(micro_usd),0) as spent from ai_spend where day=${today()}`
  return Number(row.spent) < dailyBudget()
}
export async function spend(inputTokens: number) {
  const day = today()
  const run = readingRun(day)
  await db()`insert into ai_spend(run,day,visitor,fingerprint,micro_usd) values(${run},${day},${run},'type-search',${decisionCost(inputTokens)})
    on conflict (run) do update set micro_usd=ai_spend.micro_usd+excluded.micro_usd`
}
// Gemini Decision 2 bills input only, at $0.10 per million tokens.
const decisionCost = (inputTokens: number) => Math.ceil(inputTokens * 0.1)

type Tokens = { inputTokens?: number; outputTokens?: number }
// Paid text rates, counting cached input at full price and ignoring free search allowances.
export function costMeter(now = Date.now()) {
  // Gemini 3.8 Flash standard text prices in micro-USD per token.
  // https://aistudio.google.com/docs/pricing#gemini-3.8-flash
  const promotional = now < Date.UTC(2027, 0, 1)
  const inputRate = promotional ? 0.75 : 1.5
  const outputRate = promotional ? 3.75 : 7.5
  let total = 0
  let steps = 0
  let unknown = false
  return {
    decision(inputTokens: number) {
      total += decisionCost(inputTokens)
    },
    // Gemini 3.1 Flash-Lite, for titles and summaries.
    lite(usage: Tokens) {
      total += Math.ceil((usage.inputTokens ?? 4000) * 0.25 + (usage.outputTokens ?? 100) * 1.5)
    },
    inkling(usage: Tokens) {
      steps++
      if (usage.inputTokens == null || usage.outputTokens == null) unknown = true
      total += Math.ceil((usage.inputTokens ?? 0) * 0.3 + (usage.outputTokens ?? 0))
    },
    step(usage: Tokens, grounding: unknown) {
      steps++
      const queries = (grounding as { webSearchQueries?: unknown } | undefined)?.webSearchQueries
      if (usage.inputTokens == null || usage.outputTokens == null) unknown = true
      total +=
        Math.ceil((usage.inputTokens ?? 0) * inputRate + (usage.outputTokens ?? 0) * outputRate) +
        (Array.isArray(queries) ? queries.length : grounding ? 1 : 0) * 14_000
    },
    charge(complete: boolean) {
      return complete && steps && !unknown ? Math.max(total, 1) : Math.max(total, reserve)
    },
  }
}
export type Meter = ReturnType<typeof costMeter>

export async function settle(run: string, amount: number) {
  const sql = db()
  await sql`update ai_spend set micro_usd=${amount},active_until=null where run=${run} and active_until is not null`
}

export async function readJson(request: Request, max?: number): Promise<unknown> {
  const body = await readBody(request, max)
  return 'value' in body ? body.value : null
}

// Bound both fixed-length and streamed JSON bodies before parsing them.
export async function readBody(request: Request, max = 16_384): Promise<{ value: unknown } | { problem: 'large' | 'invalid' }> {
  if (Number(request.headers.get('content-length')) > max) return { problem: 'large' }
  if (!request.body) return { problem: 'invalid' }
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  let length = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return { value: JSON.parse(text + decoder.decode()) }
      length += value.byteLength
      if (length > max) {
        await reader.cancel()
        return { problem: 'large' }
      }
      text += decoder.decode(value, { stream: true })
    }
  } catch {
    return { problem: 'invalid' }
  } finally {
    reader.releaseLock()
  }
}
