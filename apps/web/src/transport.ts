import type { ChatEvent, Conversation } from './server/turn'
import type { Subject, Usage } from './contracts'
import { codeOf } from './ops'
import type { Visual } from './script'
import type { BotMessage, Thread } from './threads'

export async function readUsage(): Promise<Usage> {
  const response = await fetch('/api/usage', { cache: 'no-store' })
  if (!response.ok) throw Error('Usage unavailable')
  return response.json()
}

function describeSubject(s: Subject) {
  if (s.kind === 'person') return { name: s.person.name, code: s.person.code, social: s.person.type?.social }
  if (s.kind === 'type') return { code: codeOf(s.type), social: s.type.social }
  return { order: s.order }
}

// Keep enough of the visual for a follow-up like “same people, but on Gathering”.
function displayed(v?: Visual) {
  switch (v?.kind) {
    case 'webSources':
      return { sources: v.links.map(link => link.title) }
    case 'analytics':
      return v.chart
    case 'results':
      return { query: v.page.query, total: v.page.total, people: v.page.people.map((p) => p.name) }
    case 'profile':
      return { person: v.person.name, code: v.person.code }
    case 'pair':
      return { people: v.people.map((p) => p.name) }
    case 'diagram':
      return { code: codeOf(v.type), social: v.type.social }
    case 'types':
      return v.subjects.map(describeSubject)
    case 'spectra':
      return v.rows.map(({ left, right, points }) => ({ left, right, points: points.map(({ label, low, high }) => ({ label, low, high })) }))
    case 'practice':
      return v.exercise.steps.map((s) => ({ observation: v.exercise.clues[s.clue].text, question: s.question, answer: s.answer }))
  }
}

// Messages can arrive before a queued reply starts. Pair by turn rather than
// treating the visual order of queued bubbles as the model's conversation.
export function history(thread: Thread): Conversation {
  const questions = thread.messages.filter((m) => m.role === 'user' && !m.queued)
  const replies = thread.messages.filter((m) => m.role === 'bot')
  const messages: Conversation['messages'] = []
  questions.forEach((q, i) => {
    const reply = replies[i]
    if (reply && reply.status !== 'done') {
      // A failed generation has no assistant content, but "try again" still needs the request.
      if (reply.status === 'error') {
        messages.push({ role: 'user', content: q.text }, { role: 'assistant', content: 'The previous request failed before I could answer.' })
      }
      return
    }
    messages.push({ role: 'user', content: q.text })
    if (!reply) return
    const context = reply.visuals?.length ? reply.visuals.map(displayed) : displayed(reply.visual)
    const content = reply.text.slice(0, 3200) + (context ? '\nDisplayed: ' + JSON.stringify(context) : '')
    if (content.trim()) messages.push({ role: 'assistant', content: content.slice(0, 5000) })
  })
  const entry = thread.entry
  const context = entry?.kind === 'lesson'
    ? { ...entry, covered: [...new Set([...entry.covered, ...replies.flatMap(r => r.status === 'done' ? r.covered ?? [] : [])])] }
    : entry
  // Retry appends a new turn. A failed welcome still needs the lesson opening.
  const retryOpening = entry?.kind === 'lesson' && !thread.before && questions.length > 1 &&
    questions.every(q => q.text === questions[0].text) && replies.every(r => r.status === 'error' || r.status === 'stopped')
  return { ...(context && { entry: context }), threadId: thread.id, firstTurn: thread.messages.length === 1 || retryOpening, messages: messages.slice(-15) }
}

export async function streamReply(
  body: Conversation,
  signal: AbortSignal,
  current: Usage,
  update: (usage: Usage) => void,
  patch: (next: Partial<BotMessage>) => void,
  setTitle: (title: string) => void,
  run: string,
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
    patch({ status: 'error', text: data?.error || 'Couldn’t start this reply. Try again.' })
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
