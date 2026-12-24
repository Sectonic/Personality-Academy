import { wordless } from './attachments'
import type { Attachment } from './attachments'
import { lessonTitle } from './lessons'
import { savedType } from './saved-type'
import { history, readUsage, streamReply } from './transport'
import type { ThreadEdit, RecentPage, TurnPage } from './server/chats'
import type { EntryContext } from './entry'
import type { Usage } from './contracts'
import { answer } from './script'
import type { Reply, Visual } from './script'

export type UserMessage = { id: string; seq: number; role: 'user'; text: string; queued: boolean; attachments?: readonly Attachment[] }
export type BotMessage = {
  id: string
  seq: number
  role: 'bot'
  text: string
  status: 'thinking' | 'streaming' | 'done' | 'stopped' | 'limit' | 'error'
  visual?: Visual
  visuals?: Visual[]
  steps?: string[]
  covered?: number[]
  notice?: string
  run?: string
}
export type Message = UserMessage | BotMessage
export type Thread = {
  entry?: EntryContext
  lessonId?: string | null
  activity?: string
  before?: string
  unloaded?: boolean
  loading?: boolean
  historyError?: boolean
  id: string
  title: string
  renamed?: boolean
  pinned: boolean
  busy: boolean
  messages: readonly Message[]
}
export type ChatState = {
  moreRecent?: boolean
  loadingRecent?: boolean
  recentError?: boolean
  usage: Usage | null
  threads: readonly Thread[]
  activeId: string | null
  seq: number
}

export const UNTITLED = 'New chat'

type Options = {
  live?: boolean
  persist?: boolean
  reply?: (question: string) => Reply
  // Runs fn after ms and returns a way to cancel it. Tests pass their own clock.
  schedule?: (fn: () => void, ms: number) => () => void
}

const SEEDS = [
  ['MF Ti/Ne CP/S(B)', true, 'Show me MF Ti/Ne CP/S(B) #3.'],
  ['The four Animals', false, 'Explain the four Animals'],
  ['Kristen Stewart and Will Smith', false, 'Compare Kristen Stewart and Will Smith.'],
] as const

// Each thread replies on its own clock and keeps its own queue, so a
// message sent while one is replying waits its turn there without holding up any other thread.
export function createChat({
  live = false,
  persist = live,
  reply = answer,
  schedule = (fn, ms) => {
    const t = setTimeout(fn, ms)
    return () => clearTimeout(t)
  },
}: Options = {}) {
  let seq = 0
  let threadSeq = 0
  const running = new Map<string, () => void>()
  const listeners = new Set<() => void>()

  const user = (text: string, queued = false, attachments: readonly Attachment[] = []): UserMessage => ({ id: `m${++seq}`, seq, role: 'user', text, queued, ...(attachments.length && { attachments }) })
  const bot = (over: Partial<BotMessage> = {}): BotMessage => ({ id: `m${++seq}`, seq, role: 'bot', text: '', status: 'thinking', ...over })
  const thread = (title: string, messages: Message[], pinned = false): Thread => ({
    id: live ? crypto.randomUUID() : `t${++threadSeq}`,
    title,
    pinned,
    busy: false,
    messages,
  })

  const seeded = live
    ? []
    : SEEDS.map(([title, pinned, q]) => {
        const r = reply(q)
        return thread(title, [user(q), bot({ text: r.text, visual: r.visual, status: 'done' })], pinned)
      })
  let state: ChatState = { threads: seeded, activeId: null, seq, usage: null, loadingRecent: persist }

  let restored = false
  let fetchingRecent = false
  const set = (next: Partial<ChatState>) => {
    state = { ...state, ...next, seq }
    listeners.forEach((l) => l())
  }
  const find = (id: string) => state.threads.find((t) => t.id === id)
  const patch = (id: string, change: (t: Thread) => Thread) => set({ threads: state.threads.map((t) => (t.id === id ? change(t) : t)) })
  const patchMessage = (id: string, messageId: string, change: Partial<BotMessage>) =>
    patch(id, (t) => ({ ...t, messages: t.messages.map((m) => (m.id === messageId && m.role === 'bot' ? { ...m, ...change } : m)) }))

  let pendingUsage: Promise<void> | undefined
  function updateUsage(usage: Usage) {
    const previous = state.usage
    if (previous && (usage.resetAt < previous.resetAt || (usage.resetAt === previous.resetAt && usage.used < previous.used))) return
    set({ usage })
  }
  let recentCursor: string | undefined
  const removed = new Set<string>()

  async function loadRecent() {
    if (!persist || fetchingRecent || (restored && !recentCursor)) return
    fetchingRecent = true
    const initial = !restored
    const selection = initial ? state.activeId : null
    const params = new URLSearchParams()
    if (selection && /^[a-f0-9-]{36}$/i.test(selection)) params.set('selected', selection)
    else if (!initial && recentCursor) params.set('recent', recentCursor)
    set({ loadingRecent: true, recentError: false })
    try {
      const response = await fetch('/api/threads' + (params.size ? '?' + params : ''), { cache: 'no-store' })
      if (!response.ok) throw Error('History unavailable')
      const page: RecentPage = await response.json()
      const activeId = selection && state.activeId === selection && !page.selected && !find(selection)
        ? null : state.activeId
      const incoming: Thread[] = page.threads.filter((t) => !find(t.id) && !removed.has(t.id)).map((t) => ({
        ...t, busy: false,
        ...(t.id === selection && page.selected ? page.selected : { messages: [], unloaded: true }),
      }))
      recentCursor = page.next
      restored = true
      // Keep locally active chats first. A restored chat may be older than the first page.
      const threads = [...state.threads, ...incoming].sort((a, b) => {
        if (!a.activity || !b.activity) return Number(!!a.activity) - Number(!!b.activity)
        return Number(BigInt(b.activity) - BigInt(a.activity))
      })
      fetchingRecent = false
      set({ activeId, threads, moreRecent: !!recentCursor, loadingRecent: false })
      if (selection) resume(selection)
      if (activeId && activeId !== selection && !find(activeId)) {
        restored = false
        await loadRecent()
      } else if (activeId && find(activeId)?.unloaded) void loadOlder(activeId)
    } catch {
      fetchingRecent = false
      set({ loadingRecent: false, recentError: true })
    }
  }

  function selectRoute(id: string | null) {
    if (id && find(id)) {
      if (id !== state.activeId) open(id)
      return
    }
    if (id && !removed.has(id)) {
      restored = false
      set({ activeId: id, loadingRecent: true })
      if (state.usage) void loadRecent()
    } else if (state.activeId) newThread()
  }

  async function loadOlder(id: string) {
    const thread = find(id)
    if (!persist || !thread || thread.loading || (!thread.unloaded && !thread.before)) return
    const params = new URLSearchParams({ thread: id })
    if (thread.before) params.set('before', thread.before)
    patch(id, (t) => ({ ...t, loading: true, historyError: false }))
    try {
      const response = await fetch('/api/threads?' + params, { cache: 'no-store' })
      if (!response.ok) throw Error('Messages unavailable')
      const page: TurnPage = await response.json()
      patch(id, (t) => ({
        ...t, unloaded: false, loading: false, before: page.before, entry: page.entry ?? t.entry,
        messages: [...page.messages, ...t.messages],
      }))
      resume(id)
    } catch {
      patch(id, (t) => ({ ...t, loading: false, historyError: true }))
    }
  }

  function open(id: string) {
    if (!find(id)) return
    set({ activeId: id })
    if (find(id)?.unloaded) void loadOlder(id)
  }

  // Serialize edits so the last pin/rename wins even across a quick series of clicks.
  let edits = Promise.resolve()
  function edit(change: ThreadEdit) {
    if (!persist) return
    edits = edits
      .then(async () => {
        const response = await fetch('/api/threads', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(change),
          keepalive: true,
        })
        if (!response.ok) throw Error('Could not save chat changes')
      })
      .catch(() => {
        restored = false
      })
  }

  function refreshUsage() {
    return (pendingUsage ??= readUsage()
      .then(updateUsage)
      .catch(() => {})
      .then(() => restored ? undefined : loadRecent())
      .finally(() => {
        pendingUsage = undefined
      }))
  }

  // The assistant may have changed the saved type. Guests have none to read.
  const syncType = () => void (state.usage?.email && savedType.load())

  // Reading a saved run never resubmits the question or uses another message.
  function resume(id: string) {
    if (running.has(id)) return
    const turn = find(id)?.messages.find((m): m is BotMessage =>
      m.role === 'bot' && !!m.run && m.status === 'thinking')
    if (!turn?.run) return
    const run = turn.run
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    let failures = 0
    running.set(id, () => {
      controller.abort()
      clearTimeout(timer)
      edit({ action: 'stop', id, run })
    })
    patch(id, t => ({ ...t, busy: true }))
    async function check() {
      try {
        const res = await fetch('/api/chat?run=' + run, { cache: 'no-store', signal: controller.signal })
        if (!res.ok) throw Error('Run unavailable')
        const { message, title }: { message: BotMessage; title: string } = await res.json()
        if (controller.signal.aborted) return
        failures = 0
        patchMessage(id, turn!.id, { ...message, id: turn!.id, seq: turn!.seq })
        if (message.status !== 'thinking') {
          patch(id, t => t.renamed ? t : { ...t, title })
          finish(id)
          resume(id)
          syncType()
          return
        }
      } catch {
        if (controller.signal.aborted) return
        if (++failures >= 5) {
          patchMessage(id, turn!.id, { status: 'error', text: 'Couldn’t reconnect. Refresh to check the reply.' })
          finish(id)
          return
        }
      }
      timer = setTimeout(check, 1300)
    }
    void check()
  }

  function start(id: string, question: string) {
    if (live) {
      const body = history(find(id)!)
      const run = crypto.randomUUID()
      const message = bot({ run })
      const controller = new AbortController()
      running.set(id, () => {
        controller.abort()
        edit({ action: 'stop', id, run })
      })
      patch(id, (t) => ({ ...t, busy: true, messages: [...t.messages, message] }))
      const apply = (change: Partial<BotMessage>) => {
        if (!controller.signal.aborted) patchMessage(id, message.id, change)
      }
      void (async () => {
        try {
          if (!state.usage || pendingUsage || Date.parse(state.usage.resetAt) <= Date.now()) await refreshUsage()
          if (savedType.pending()) await savedType.pending()
          if (controller.signal.aborted) return
          if (!state.usage) throw Error('Usage unavailable')
          await streamReply(body, controller.signal, state.usage, updateUsage, apply, (title) => {
            patch(id, (t) => (t.renamed ? t : { ...t, title }))
          }, run, syncType)
        } catch {
          apply({ status: 'error', text: 'Couldn’t connect to Personality Academy. Please try again.' })
        } finally {
          if (!controller.signal.aborted) finish(id)
        }
      })()
      return
    }
    const plan = reply(question)
    const words = plan.text.split(' ')
    const message = bot()
    patch(id, (t) => ({ ...t, busy: true, messages: [...t.messages, message] }))
    let i = 0
    const tick = () => {
      i++
      if (i < words.length) {
        patchMessage(id, message.id, { text: words.slice(0, i).join(' '), status: 'streaming' })
        running.set(id, schedule(tick, 42))
      } else {
        patchMessage(id, message.id, { text: plan.text, status: 'done', visual: plan.visual })
        finish(id)
      }
    }
    running.set(id, schedule(tick, 900))
  }

  function finish(id: string) {
    running.delete(id)
    const next = find(id)?.messages.find((m): m is UserMessage => m.role === 'user' && m.queued)
    patch(id, (t) => ({ ...t, busy: false, messages: t.messages.map((m) => (m === next ? { ...m, queued: false } : m)) }))
    if (next) start(id, next.text)
  }

  function send(text: string, id = state.activeId, entry?: EntryContext, files: readonly Attachment[] = []) {
    // Files can be sent without a word. Every turn still needs a question to be found by.
    const q = text.trim() || (files.length ? wordless : '')
    if (!q) return false
    if (id === null) {
      const title = q.length > 34 ? `${q.slice(0, 33).trim()}…` : q
      const created = thread(entry?.kind === 'lesson' ? lessonTitle(entry.id, title) : title, [user(q, false, files)])
      if (entry) created.entry = entry
      set({ threads: [created, ...state.threads], activeId: created.id })
      start(created.id, q)
      return true
    }
    const current = find(id)
    if (!current || current.unloaded) return false
    const updated = { ...current, activity: undefined, messages: [...current.messages, user(q, current.busy, files)] }
    set({ threads: [updated, ...state.threads.filter((t) => t.id !== id)] })
    if (!current.busy) start(id, q)
    return true
  }

  function newThread() {
    set({ activeId: null })
  }

  return {
    getState: () => state,
    selectRoute,
    refreshUsage,
    subscribe: (l: () => void) => (listeners.add(l), () => void listeners.delete(l)),
    send,
    newThread,
    // A question from another page always opens its own thread.
    ask: (text: string, files?: readonly Attachment[]) => send(text, null, undefined, files),
    open,
    loadRecent,
    loadOlder,
    retry(messageId: string) {
      const t = state.activeId && find(state.activeId)
      if (!t || t.busy) return false
      const replies = t.messages.filter(m => m.role === 'bot')
      const index = replies.findIndex(m => m.id === messageId && (m.status === 'error' || m.status === 'stopped'))
      const question = t.messages.filter((m): m is UserMessage => m.role === 'user' && !m.queued)[index]
      return !!question && send(question.text, t.id, undefined, question.attachments)
    },
    stop(id = state.activeId) {
      if (id === null) return
      const cancel = running.get(id)
      if (!cancel) return
      cancel()
      patch(id, (t) => ({
        ...t,
        messages: t.messages.map((m) =>
          m.role === 'bot' && (m.status === 'thinking' || m.status === 'streaming') ? { ...m, status: 'stopped' as const } : m,
        ),
      }))
      finish(id)
    },
    togglePin(id: string) {
      const t = find(id)
      if (!t) return
      edit({ action: 'pin', id, pinned: !t.pinned })
      patch(id, (t) => ({ ...t, pinned: !t.pinned }))
    },
    rename(id: string, title: string) {
      const name = title.trim()
      if (name) edit({ action: 'rename', id, title: name })
      if (name) patch(id, (t) => ({ ...t, title: name, renamed: true }))
      return !!name
    },
    remove(id: string) {
      removed.add(id)
      edit({ action: 'remove', id })
      running.get(id)?.()
      running.delete(id)
      const threads = state.threads.filter((t) => t.id !== id)
      const activeId = state.activeId === id ? (threads[0]?.id ?? null) : state.activeId
      set({ threads, activeId })
      if (activeId && find(activeId)?.unloaded) void loadOlder(activeId)
    },
  }
}

// One store for the whole visit, shared by every route. The server never writes to it:
// the browser loads usage after hydration.
export const chat = createChat({ live: true })
