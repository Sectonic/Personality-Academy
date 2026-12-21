import '../db/require-local'
import { mkdir, writeFile } from 'node:fs/promises'
import { inspect, type Turn } from './checks'
import { cases, type Scenario } from './cases'
import { respond, type SourceReference } from '../src/server/agent'
import { conversation, type ChatEvent } from '../src/server/turn'
import { chatMode, flashModel } from '../src/server/provider'
import { costMeter } from '../src/server/guards'
import { db } from '../src/server/db'
import { history } from '../src/transport'
import type { Message } from '../src/threads'
import type { AgentVisual } from '../src/contracts'

const [label, ...ids] = process.argv.slice(2)
if (!label || !/^[a-z0-9_-]+$/i.test(label) || ids.some((id) => !cases.some((c) => c.id === id)))
  throw Error('Supply a new run name and optional case IDs from evals/cases.ts')
if (chatMode() !== 'gemini') throw Error('Set GEMINI_API_KEY and use the Gemini provider')
const selected = cases.filter((c) => !ids.length || ids.includes(c.id))
const dir = '.review.local/' + label
await mkdir('.review.local', { recursive: true })
await mkdir(dir)
await writeFile(
  dir + '/run.json',
  JSON.stringify({
    model: flashModel,
    cases: selected.map((c) => c.id),
    recall: !!process.env.PA_SUPERMEMORY_READ_KEY,
    scenarios: selected,
    started: new Date().toISOString(),
  }),
)

async function play(scenario: Scenario) {
  const messages: Message[] = []
  const id = crypto.randomUUID()
  const turns: Turn[] = []
  for (const question of scenario.turns) {
    messages.push({ role: 'user', id: crypto.randomUUID(), text: question, queued: false, seq: messages.length })
    const body = conversation.parse(
      history({ id, title: '', busy: false, pinned: false, messages, entry: scenario.entry }),
    )
    const meter = costMeter()
    const run = crypto.randomUUID()
    const sources: SourceReference[] = []
    let saved = false
    let recalled = 0
    const stream = respond(
      body,
      AbortSignal.timeout(100_000),
      async (reply) => {
        saved = reply.status === 'done'
        recalled = (reply.recallKeys?.length ?? 0) / 2
      },
      { visitor: id, network: id, run, meter, onSource: (hit) => sources.push(hit) },
    )
    const events: ChatEvent[] = (await new Response(stream).text())
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line))
    const text = events.map((e) => ('text' in e ? e.text : '')).join('')
    const visuals: AgentVisual[] = events.flatMap((e) => ('visual' in e ? [e.visual] : []))
    const steps =
      events
        .slice()
        .reverse()
        .find((e) => 'steps' in e)?.steps ?? []
    const ok =
      saved && events.some((e) => 'done' in e) && !events.some((e) => 'error' in e) && !!(text.trim() || visuals.length)
    turns.push({
      question,
      text,
      sources,
      display: inspect(text),
      visuals,
      steps,
      recalled,
      ok,
      microUsd: meter.charge(ok),
    })
    if (!ok) break
    messages.push({
      role: 'bot',
      id: run,
      text,
      visuals,
      seq: messages.length,
      status: 'done',
      covered: events
        .slice()
        .reverse()
        .find((e) => 'covered' in e)?.covered,
    })
  }
  await writeFile(dir + '/' + scenario.id + '.json', JSON.stringify(turns, null, 2))
  const ok = turns.every((t) => t.ok) && turns.length === scenario.turns.length
  console.log(
    scenario.id,
    ok ? 'complete' : 'failed',
    turns.map((t) => t.visuals.map((v) => v.kind)),
  )
  if (!ok) process.exitCode = 1
}

try {
  const queue = selected.values()
  async function worker() {
    for (const scenario of queue) await play(scenario)
  }
  await Promise.all(Array.from({ length: 3 }, worker))
} finally {
  await db().end()
}
