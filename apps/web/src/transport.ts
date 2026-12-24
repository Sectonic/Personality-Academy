import { upgraded } from './people-filter'
import { isStored, maxSentFiles, missingFiles } from './attachments'
import type { StoredFile } from './attachments'
import { historyBudget, messageMax, tokensOf } from './limits'
import type { ChatEvent, Conversation } from './server/turn'
import type { Exercise, Profile, Subject, TraitPole, Usage } from './contracts'
import { EXAMPLE, PEOPLE, PERSON_IDS, codeOf, orderCode, placeOf } from './ops'
import type { PersonId, TypeSpec } from './ops'
import { CASE } from './script'
import type { Visual } from './script'
import type { BotMessage, Thread, UserMessage } from './threads'

export async function readUsage(): Promise<Usage> {
  const response = await fetch('/api/usage', { cache: 'no-store' })
  if (!response.ok) throw Error('Usage unavailable')
  return response.json()
}

const describePerson = ({ name, code, type }: Pick<Profile, 'name' | 'code' | 'type'>) => ({ name, code, social: type?.social ?? null })
const describeType = (type: TypeSpec) => ({ code: codeOf(type), social: type.social })
const describeFeatured = (id: PersonId) => ({ name: PEOPLE[id].name, ...describeType(PEOPLE[id]) })

function describeSubject(s: Subject) {
  if (s.kind === 'person') return describePerson(s.person)
  if (s.kind === 'type') return describeType(s.type)
  return { order: orderCode(s.order) }
}

const describePole = ({ low, high, best, worst, total }: TraitPole) => ({ percent: [low, high], rank: [best, worst], of: total })
const describeExercise = ({ clues, steps, read }: Exercise) => ({
  steps: steps.map(({ clue, question, options, answer, why }) => ({ observation: clues[clue].text, prompted: clues[clue].prompted, question, options, answer, why })),
  read,
})

// Everything a card showed, so a follow-up like “same people, but on Gathering” or “what was the second
// one’s type?” has it. Every kind of card has to answer here.
export function displayed(v: Visual): object {
  switch (v.kind) {
    case 'webSources':
      return { sources: v.links.map(({ title, url }) => ({ title, url })) }
    case 'analytics':
      return v.chart
    case 'results':
      return { query: upgraded(v.page.query), total: v.page.total, people: v.page.people.map(describePerson) }
    case 'profile':
      return describePerson(v.person)
    case 'pair':
      return { people: v.people.map(describePerson) }
    case 'diagram':
      return describeType(v.type)
    case 'types':
      return v.subjects.map(describeSubject)
    case 'spectra':
      return v.rows.map(({ left, right, points }) => ({
        left,
        right,
        points: points.map(({ label, low, high, leftPole, rightPole }) => ({
          label, low, high,
          ...(leftPole && { [left]: describePole(leftPole) }),
          ...(rightPole && { [right]: describePole(rightPole) }),
        })),
      }))
    case 'practice':
      return describeExercise(v.exercise)
    case 'type':
      return v.of === 'example' ? describeType(EXAMPLE) : describeFeatured(v.of)
    case 'compare':
      return [v.a, v.b].map(describeFeatured)
    case 'people':
      return { people: PERSON_IDS.map(describeFeatured) }
    case 'stack':
      return { order: orderCode(v.order) }
    case 'spectrum':
      return { order: orderCode(v.order), energy: placeOf(v.order) }
    case 'case':
      return describeExercise(CASE)
  }
}

// A question and its reply as they are sent to the model, or nothing for a turn that was stopped.
export function turnMessages({ text }: Pick<UserMessage, 'text'>, reply?: BotMessage): Conversation['messages'] {
  // The reply's run names the turn, here and after a reload.
  const asked = { role: 'user' as const, content: text, ...(reply?.run && { run: reply.run }) }
  if (!reply) return [asked]
  // A failed generation has no assistant content, but "try again" still needs the request.
  if (reply.status === 'error') return [asked, { role: 'assistant', content: 'The previous request failed before I could answer.' }]
  if (reply.status !== 'done') return []
  const shown = reply.visuals?.length ? reply.visuals.map(displayed) : reply.visual && displayed(reply.visual)
  const content = reply.text + (shown ? '\nDisplayed: ' + JSON.stringify(shown) : '')
  return content.trim() ? [asked, { role: 'assistant', content }] : [asked]
}

// Messages can arrive before a queued reply starts. Pair by turn rather than
// treating the visual order of queued bubbles as the model's conversation.
export function history(thread: Thread): Conversation {
  const questions = thread.messages.filter((m): m is UserMessage => m.role === 'user' && !m.queued)
  const replies = thread.messages.filter((m) => m.role === 'bot')
  // Each question with the reply it got. A turn is sent whole or left out, never cut.
  const turns = questions.map((question, i) => ({ question, messages: turnMessages(question, replies[i]) })).filter(({ messages }) => messages.length)
  // The newest turns that fit. The server summarizes the ones before them from its own copy.
  const { sent } = historyBudget
  let from = turns.length
  for (let tokens = 0; from > 0 && turns.length - from < sent.turns; from--) {
    const { question, messages } = turns[from - 1]
    // The question being asked has a limit of its own.
    if (from < turns.length) tokens += messages.reduce((sum, { content }) => sum + tokensOf(content), tokensOf(missingFiles(question.attachments ?? [])))
    if (tokens > sent.tokens) break
  }
  const recent = turns.slice(from)
  // Files stay with the questions they came with, newest first, up to a limit. Past that, and for those
  // sent before files were kept, a message only names them. One asked about twice goes with the newer question.
  const carried = new Set<string>()
  const carry = (files: readonly StoredFile[]) =>
    files.filter(({ path }) => !carried.has(path) && carried.size < maxSentFiles && carried.add(path))
  for (const turn of [...recent].reverse()) {
    const [message] = turn.messages
    const files = turn.question.attachments ?? []
    const kept = carry(files.filter(isStored))
    const missing = files.filter((file) => !file.path || !carried.has(file.path))
    const note = missing.length ? missingFiles(missing) : ''
    if (turn !== recent.at(-1) || message.content.length + note.length <= messageMax) message.content += note
    if (kept.length) message.attachments = kept.map(({ name, mediaType, size, path }) => ({ name, mediaType, size, path }))
  }
  const entry = thread.entry
  const context = entry?.kind === 'lesson'
    ? { ...entry, covered: [...new Set([...entry.covered, ...replies.flatMap(r => r.status === 'done' ? r.covered ?? [] : [])])] }
    : entry
  // Retry appends a new turn. A failed welcome still needs the lesson opening.
  const retryOpening = entry?.kind === 'lesson' && !thread.before && questions.length > 1 &&
    questions.every(q => q.text === questions[0].text) && replies.every(r => r.status === 'error' || r.status === 'stopped')
  return { ...(context && { entry: context }), threadId: thread.id, firstTurn: thread.messages.length === 1 || retryOpening, messages: recent.flatMap((turn) => turn.messages) }
}

export async function streamReply(
  body: Conversation,
  signal: AbortSignal,
  current: Usage,
  update: (usage: Usage) => void,
  patch: (next: Partial<BotMessage>) => void,
  setTitle: (title: string) => void,
  run: string,
  typeChanged: () => void,
) {
  const submit = () => fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-PA-Run': run },
    body: JSON.stringify(body),
    signal,
  })
  let res = await submit()
  if (res.status === 401 && !signal.aborted) {
    // A long-lived tab can outlast its session receipt. Renew once, before any paid work.
    update(await readUsage())
    if (signal.aborted) return
    res = await submit()
  }
  if (res.status === 429) {
    const usage: Usage | { error: string } = await res.json()
    if ('error' in usage) {
      patch({ status: 'error', text: usage.error })
      return
    }
    update({ ...current, ...usage })
    const start = usage.networkBlocked
      ? 'This network has reached its daily message limit.'
      : `You’ve reached today’s limit of ${usage.limit} messages.`
    const reset = new Date(usage.resetAt)
    const text = Number.isNaN(reset.getTime()) ? start
      : start + ' You can chat again at ' + reset.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.'
    if (typeof window !== 'undefined' && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const words = text.split(' ')
      for (let end = 2; end < words.length && !signal.aborted; end += 2) {
        patch({ status: 'streaming', text: words.slice(0, end).join(' ') })
        await new Promise(resolve => setTimeout(resolve, 55))
      }
    }
    if (!signal.aborted) patch({ status: 'limit', text })
    return
  }
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null)
    // The host can turn a large request away before it reaches the app, with no words of its own.
    const fallback = res.status === 413 ? 'That’s too much to send at once. Remove a file or shorten your message.' : 'Couldn’t start this reply. Try again.'
    patch({ status: 'error', text: data?.error || fallback })
    return
  }
  update({ ...current, used: Number(res.headers.get('X-PA-Used')), limit: Number(res.headers.get('X-PA-Limit')) || current.limit, resetAt: res.headers.get('X-PA-Reset') || current.resetAt })
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  const visuals: Visual[] = []
  let buffer = '',
    text = ''
  for (;;) {
    const chunk = await reader.read()
    if (chunk.done) throw Error('Incomplete stream')
    buffer += chunk.value
    // Mobile connections often deliver many events at once. Publish the combined
    // update once per read so Markdown and charts don't re-render for every token.
    const next: Partial<BotMessage> = {}
    let end
    while ((end = buffer.indexOf('\n')) !== -1) {
      const event: ChatEvent = JSON.parse(buffer.slice(0, end))
      buffer = buffer.slice(end + 1)
      if ('done' in event) {
        patch({ ...next, status: 'done' })
        return
      }
      if ('error' in event) {
        patch({ ...next, status: 'error', text: event.error })
        return
      }
      if ('reset' in event) {
        text = ''
        visuals.length = 0
        next.text = ''
        next.visuals = []
        next.status = 'thinking'
      }
      if ('steps' in event) next.steps = event.steps
      if ('covered' in event) next.covered = event.covered
      if ('notice' in event) next.notice = event.notice
      if ('savedType' in event) typeChanged()
      if ('title' in event && !signal.aborted) setTitle(event.title)
      if ('visual' in event) {
        visuals.push(event.visual)
        next.status = 'streaming'
        next.visuals = [...visuals]
      }
      if ('text' in event && event.text) {
        text += event.text
        next.status = 'streaming'
        next.text = text
      }
    }
    if (next.steps || next.covered || next.status || next.notice !== undefined) patch(next)
  }
}
