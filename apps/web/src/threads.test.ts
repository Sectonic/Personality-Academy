import { expect, test } from 'bun:test'
import { createChat } from './threads'
import type { BotMessage, Message, Thread } from './threads'

// A clock the test advances by hand: run() fires every timer that is due, in order.
function clock() {
  let now = 0
  let timers: { at: number; fn: () => void }[] = []
  return {
    schedule: (fn: () => void, ms: number) => {
      const timer = { at: now + ms, fn }
      timers.push(timer)
      return () => void (timers = timers.filter((t) => t !== timer))
    },
    run(ms: number) {
      const end = now + ms
      for (;;) {
        const next = timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0]
        if (!next) break
        timers = timers.filter((t) => t !== next)
        now = next.at
        next.fn()
      }
      now = end
    },
  }
}

const setup = () => {
  const time = clock()
  const chat = createChat({ schedule: time.schedule, reply: (q) => ({ text: `one two three ${q}` }) })
  const active = () => chat.getState().threads.find((t) => t.id === chat.getState().activeId)!
  const shape = (ms: readonly Message[]) =>
    ms.map((m) => (m.role === 'user' ? `u:${m.text}${m.queued ? ' (queued)' : ''}` : `b:${m.status}:${m.text}`))
  return { time, chat, active, shape }
}

test('starts in the new chat view with finished examples in history', () => {
  const { chat } = setup()
  expect(chat.getState().threads.map((t) => [t.title, t.pinned])).toEqual([
    ['MF Ti/Ne CP/S(B)', true],
    ['The four Animals', false],
    ['Kristen Stewart and Will Smith', false],
  ])
  expect(chat.getState().activeId).toBeNull()
  expect(chat.getState().threads.every((t) => !t.busy && (t.messages[1] as BotMessage).status === 'done')).toBe(true)
})

test('a reply thinks, streams word by word, then finishes', () => {
  const { time, chat, active, shape } = setup()
  chat.newThread()
  expect(chat.send('  hello  ')).toBe(true)
  expect(active().title).toBe('hello')
  expect(shape(active().messages)).toEqual(['u:hello', 'b:thinking:'])
  time.run(900)
  expect(shape(active().messages)[1]).toBe('b:streaming:one')
  time.run(42 * 3)
  expect(shape(active().messages)[1]).toBe('b:done:one two three hello')
  expect(active().busy).toBe(false)
  expect(chat.send('   ')).toBe(false)
})

test('messages sent while replying queue in order and each gets its own answer', () => {
  const { time, chat, active, shape } = setup()
  chat.newThread()
  chat.send('a')
  chat.send('b')
  chat.send('c')
  expect(shape(active().messages)).toEqual(['u:a', 'b:thinking:', 'u:b (queued)', 'u:c (queued)'])
  time.run(900 + 42 * 3)
  expect(shape(active().messages)).toEqual(['u:a', 'b:done:one two three a', 'u:b', 'u:c (queued)', 'b:thinking:'])
  time.run(5000)
  expect(shape(active().messages).slice(-2)).toEqual(['b:done:one two three b', 'b:done:one two three c'])
  expect(active().busy).toBe(false)
})

test('stop ends the current reply where it is and moves on to the queue', () => {
  const { time, chat, active, shape } = setup()
  chat.newThread()
  chat.send('a')
  chat.send('b')
  time.run(900 + 42)
  chat.stop()
  expect(shape(active().messages)).toEqual(['u:a', 'b:stopped:one two', 'u:b', 'b:thinking:'])
  time.run(5000)
  expect(shape(active().messages).at(-1)).toBe('b:done:one two three b')
  chat.stop()
  expect(active().busy).toBe(false)
})

test('threads reply at the same time, each on its own queue', () => {
  const { time, chat, shape } = setup()
  chat.send('a')
  const first = chat.getState().activeId!
  chat.ask('b')
  const second = chat.getState().activeId!
  expect(second).not.toBe(first)
  chat.send('c')
  const of = (id: string) => chat.getState().threads.find((t) => t.id === id)!
  expect([of(first).busy, of(second).busy]).toEqual([true, true])
  time.run(900 + 42 * 3)
  expect(shape(of(first).messages)).toEqual(['u:a', 'b:done:one two three a'])
  expect(shape(of(second).messages)).toEqual(['u:b', 'b:done:one two three b', 'u:c', 'b:thinking:'])
})

test('new chat clears the selection without allocating a thread until the first real message', () => {
  const { chat, active, time } = setup()
  const history = chat.getState().threads
  chat.open(history[0].id)
  chat.newThread()
  chat.newThread()
  chat.stop()
  expect(chat.send('   ')).toBe(false)
  expect(chat.getState().activeId).toBeNull()
  expect(chat.getState().threads).toBe(history)
  chat.open(history[1].id)
  expect(active()).toBe(history[1])
  chat.newThread()
  chat.send('  My question  ')
  const first = active()
  expect(first.title).toBe('My question')
  expect(first.messages[0]).toMatchObject({ role: 'user', text: 'My question' })
  chat.send('Another')
  expect(chat.getState().threads).toHaveLength(history.length + 1)
  chat.newThread()
  time.run(5000)
  expect(chat.getState().activeId).toBeNull()
  expect(chat.getState().threads[0].busy).toBe(false)
})

test('a landing question always starts a conversation, but a blank one leaves the current chat alone', () => {
  const { chat, active } = setup()
  chat.ask('Compare two types')
  const first = active()
  expect(chat.ask('  ')).toBe(false)
  expect(active()).toBe(first)
  chat.ask('Explain the four Animals')
  expect(active().id).not.toBe(first.id)
  expect(chat.getState().threads).toHaveLength(5)
})

test('pin, rename and delete, including a thread that is mid-reply', () => {
  const { time, chat, active } = setup()
  chat.send('a long question that runs well past the title limit for sure')
  expect(active().title).toBe('a long question that runs well pa…')
  const id = active().id
  chat.togglePin(id)
  expect(active().pinned).toBe(true)
  expect(chat.rename(id, '  ')).toBe(false)
  expect(chat.rename(id, ' Renamed ')).toBe(true)
  expect(active().title).toBe('Renamed')
  chat.remove(id)
  time.run(5000)
  expect(chat.getState().threads.map((t) => t.id)).not.toContain(id)
  expect(active().title).toBe('MF Ti/Ne CP/S(B)')
  for (const t of chat.getState().threads) chat.remove(t.id)
  expect(chat.getState().threads).toEqual([])
  expect(chat.getState().activeId).toBeNull()
  chat.send('Fresh start')
  expect(chat.getState().threads).toHaveLength(1)
  expect(active().title).toBe('Fresh start')
})

test('live titles apply only to their original thread and respect a manual rename', async () => {
  const original = globalThis.fetch
  const firstTurns: boolean[] = []
  const streams: ReadableStreamDefaultController<string>[] = []
  globalThis.fetch = (async (url, options) => {
    if (url === '/api/usage') return Response.json({ used: 0, limit: 50, resetAt: '2099-01-01' })
    firstTurns.push(JSON.parse(String(options?.body)).firstTurn)
    const body = new ReadableStream<string>({
      start(c) {
        streams.push(c)
      },
    })
    return new Response(body.pipeThrough(new TextEncoderStream()))
  }) as typeof fetch
  try {
    const store = createChat({ live: true, persist: false })
    await store.refreshUsage()
    store.ask('Show all the people with Ni and Te')
    const first = store.getState().activeId!
    store.ask('Another question')
    const second = store.getState().activeId!
    store.rename(second, 'My title')
    const finishStream = async (index: number, id: string) => {
      const finished = new Promise<void>((resolve) => {
        const off = store.subscribe(() => {
          if (!store.getState().threads.find((t) => t.id === id)?.busy) {
            off()
            resolve()
          }
        })
      })
      streams[index].enqueue(JSON.stringify({ title: index === 2 ? 'Animal stacks' : 'Ni/Te profiles' }) + '\n{"text":"Reply"}\n{"done":true}\n')
      streams[index].close()
      await finished
    }
    await finishStream(0, first)
    await finishStream(1, second)
    expect(store.getState().threads.map((t) => t.title)).toEqual(['My title', 'Ni/Te profiles'])
    store.send('More', first)
    await finishStream(2, first)
    expect(firstTurns).toEqual([true, true, false])
    expect(store.getState().threads.find(t => t.id === first)?.title).toBe('Animal stacks')
  } finally {
    globalThis.fetch = original
  }
})

test('reload restores a saved conversation without sending anything, and the next turn includes its history', async () => {
  const original = globalThis.fetch
  const requests: string[] = []
  const id = crypto.randomUUID()
  const saved: Thread = {
    id,
    title: 'Animal lesson',
    pinned: true,
    busy: false,
    messages: [
      { role: 'user', id: 'q1', seq: 1, text: 'Teach me', queued: false },
      { role: 'bot', id: 'r1', seq: 2, text: 'Let’s start', status: 'done', visual: { kind: 'case' } },
    ],
  }
  let posted: unknown
  globalThis.fetch = (async (url, init) => {
    requests.push(String(url))
    if (url === '/api/usage') return Response.json({ used: 2, limit: 50, resetAt: '2099-01-01' })
    if (url === '/api/threads') return Response.json({ threads: [{ id, pinned: true, title: saved.title, activity: '1' }] })
    if (url === '/api/threads?thread=' + id) return Response.json({ messages: saved.messages.map((m) => ({ ...m, seq: 0 })) })
    posted = JSON.parse(String(init?.body))
    return new Response('{"text":"OK"}\n{"done":true}\n')
  }) as typeof fetch
  try {
    const store = createChat({ live: true })
    await store.refreshUsage()
    expect(requests).toEqual(['/api/usage', '/api/threads'])
    expect(store.getState().threads[0].messages).toEqual([])
    store.open(id)
    expect(store.send('Too early')).toBe(false)
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(store.getState().threads[0].messages).toHaveLength(2)
    store.send('Next')
    expect(posted).toEqual({
      threadId: id,
      firstTurn: false,
      messages: [
        { role: 'user', content: 'Teach me' },
        { role: 'assistant', content: expect.stringMatching(/^Let’s start\nDisplayed: .*reading everything about a camera/) },
        { role: 'user', content: 'Next' },
      ],
    })
    await new Promise<void>((resolve) => {
      const off = store.subscribe(() => {
        if (!store.getState().threads[0].busy) {
          off()
          resolve()
        }
      })
    })
    expect(store.getState().seq).toBe(2)
    expect(store.getState().threads).toHaveLength(1)
  } finally {
    globalThis.fetch = original
  }
})

test('history pages deduplicate requests, recover from errors and preserve the current thread', async () => {
  const original = globalThis.fetch
  const id = crypto.randomUUID()
  const second = crypto.randomUUID()
  const summary = { id, pinned: false, title: 'Older chat', activity: '12' }
  const turn = (n: number): Message[] => [
    { id: 'q' + n, role: 'user', text: 'Q' + n, seq: 0, queued: false },
    { id: 'r' + n, role: 'bot', text: 'A' + n, seq: 0, status: 'done' },
  ]
  let recent = 0
  let before = 0
  globalThis.fetch = (async (url) => {
    if (url === '/api/threads') return Response.json({ threads: [summary], next: '12' })
    if (url === '/api/threads?recent=12') {
      recent++
      return Response.json({ threads: [summary, { ...summary, id: second, activity: '1' }] })
    }
    if (url === '/api/threads?thread=' + id) return Response.json({ messages: turn(12), before: '12' })
    if (url === '/api/threads?thread=' + id + '&before=12') {
      if (++before === 1) return new Response(null, { status: 503 })
      return Response.json({ messages: turn(11) })
    }
    throw Error(String(url))
  }) as typeof fetch
  try {
    const store = createChat({ live: true })
    await store.loadRecent()
    expect(store.getState().moreRecent).toBe(true)
    await Promise.all([store.loadRecent(), store.loadRecent()])
    expect(recent).toBe(1)
    expect(store.getState().threads.map((t) => t.id)).toEqual([id, second])
    expect(store.getState().moreRecent).toBe(false)
    await store.loadOlder(id)
    store.open(id)
    await store.loadOlder(id)
    expect(store.getState().threads[0].historyError).toBe(true)
    expect(store.getState().threads[0].messages).toEqual(turn(12))
    const page = store.loadOlder(id)
    store.newThread()
    await Promise.all([page, store.loadOlder(id)])
    expect(before).toBe(2)
    expect(store.getState().activeId).toBeNull()
    expect(store.getState().threads[0].messages).toEqual([...turn(11), ...turn(12)])
    expect(store.getState().threads[0].before).toBeUndefined()
  } finally {
    globalThis.fetch = original
  }
})

test('direct links select the requested chat before loading and do not reopen it after New chat', async () => {
  const original = globalThis.fetch
  const id = crypto.randomUUID()
  const requests: string[] = []
  const data = { threads: [{ id, title: 'Deep link', activity: '2', pinned: false }], selected: { messages: [] } }
  globalThis.fetch = (async (url) => {
    requests.push(String(url))
    return Response.json(data)
  }) as typeof fetch
  try {
    const store = createChat({ live: true })
    store.selectRoute(id)
    expect(store.getState().activeId).toBe(id)
    expect(store.getState().loadingRecent).toBe(true)
    const loading = store.loadRecent()
    store.newThread()
    await loading
    expect(requests).toEqual(['/api/threads?selected=' + id])
    expect(store.getState().activeId).toBeNull()
    expect(store.getState().loadingRecent).toBe(false)
    store.selectRoute(id)
    expect(store.getState().activeId).toBe(id)
    expect(store.getState().threads[0].unloaded).toBeFalsy()
    store.selectRoute(null)
    expect(store.getState().activeId).toBeNull()
  } finally {
    globalThis.fetch = original
  }
})

test('streamed visuals accumulate in a single turn and are carried into the next question', async () => {
  const original = globalThis.fetch
  const events = [
    { text: 'First\n<!--visual-->' },
    { visual: { kind: 'results', page: { query: { family: 'NF' }, people: [] } } },
    { text: '\nSecond\n<!--visual-->' },
    { visual: { kind: 'results', page: { query: { family: 'SF' }, people: [] } } },
    { done: true },
  ]
  globalThis.fetch = (async (url) => url === '/api/usage'
    ? Response.json({ used: 0, limit: 50, resetAt: '2099-01-01' })
    : new Response(events.map((e) => JSON.stringify(e) + '\n').join(''))) as typeof fetch
  try {
    const store = createChat({ live: true, persist: false })
    await store.refreshUsage()
    const updates = new Set<Message>()
    store.ask('Two searches')
    const stopCounting = store.subscribe(() => {
      const message = store.getState().threads[0].messages[1]
      if (message.role === 'bot' && message.text) updates.add(message)
    })
    await new Promise<void>((resolve) => {
      const off = store.subscribe(() => {
        if (!store.getState().threads[0].busy) { off(); resolve() }
      })
    })
    const thread = store.getState().threads[0]
    const reply = thread.messages[1] as BotMessage
    stopCounting()
    expect(updates.size).toBe(1)
    expect(reply.text).toBe('First\n<!--visual-->\nSecond\n<!--visual-->')
    expect(reply.visuals?.map((v) => v.kind === 'results' && v.page.query.family)).toEqual(['NF', 'SF'])
    const { history } = await import('./transport')
    expect(history(thread).messages[1].content).toMatch(/NF.*SF/)
  } finally {
    globalThis.fetch = original
  }
})

test('retry targets the selected stopped question once and waits for the active reply', () => {
  const { chat, active } = setup()
  chat.ask('Explain the Animals')
  chat.stop()
  const failed = active().messages[1]
  expect(chat.retry(failed.id)).toBe(true)
  expect(chat.retry(failed.id)).toBe(false)
  expect(active().messages[2].text).toBe('Explain the Animals')
})

test('a refresh reconnects to the saved run without another chat POST', async () => {
  const original = globalThis.fetch
  const id = crypto.randomUUID(), run = crypto.randomUUID()
  const pending = { id: 'r2', role: 'bot', text: '', run, seq: 0, status: 'thinking' }
  const requests: string[] = []
  globalThis.fetch = (async (url, init) => {
    requests.push((init?.method ?? 'GET') + ' ' + url)
    if (url === '/api/chat?run=' + run) return Response.json({ message: { ...pending, status: 'done', text: 'Finished' }, title: 'Restored' })
    return Response.json({ threads: [{ id, title: 'Temp', pinned: false }], selected: { messages: [pending] } })
  }) as typeof fetch
  try {
    const store = createChat({ live: true })
    store.selectRoute(id)
    await store.loadRecent()
    await new Promise(resolve => setTimeout(resolve, 0))
    expect(store.getState().threads[0]).toMatchObject({ busy: false, title: 'Restored', messages: [{ text: 'Finished', status: 'done' }] })
    expect(requests).toEqual(['GET /api/threads?selected=' + id, 'GET /api/chat?run=' + run])
  } finally {
    globalThis.fetch = original
  }
})

test('a blocked request reports the applicable limit and the server reset time', async () => {
  const original = globalThis.fetch
  const resetAt = '2099-02-01T00:00:00.000Z'
  try {
    for (const networkBlocked of [true, false]) {
      const usage = { used: networkBlocked ? 3 : 50, limit: 50, networkBlocked, resetAt, mode: 'gemini' }
      globalThis.fetch = (async (url) =>
        Response.json(usage, { status: url === '/api/usage' ? 200 : 429 })) as typeof fetch
      const store = createChat({ live: true, persist: false })
      await store.refreshUsage()
      store.ask('Can you explain Play?')
      await new Promise(resolve => setTimeout(resolve, 0))
      const last = store.getState().threads[0].messages.at(-1)
      expect(last).toMatchObject({
        role: 'bot', status: 'limit',
        text: (networkBlocked ? 'This network has reached its daily message limit.' : 'You’ve reached today’s limit of 50 messages.')
          + ' You can chat again at ' + new Date(resetAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) + '.',
      })
    }
  } finally {
    globalThis.fetch = original
  }
})

test('expired chat session renews once and keeps the same run', async () => {
  const original = globalThis.fetch
  const runs: string[] = []
  let refreshes = 0
  try {
    globalThis.fetch = (async (url, options) => {
      if (url === '/api/usage') {
        refreshes++
        return Response.json({ used: 0, limit: 50, resetAt: '2099-01-01' })
      }
      runs.push(new Headers(options?.headers).get('X-PA-Run')!)
      if (runs.length === 1) return new Response(null, { status: 401 })
      return new Response('{"text":"One reply"}\n{"done":true}\n', {
        headers: { 'X-PA-Used':'1', 'X-PA-Reset':'2099-01-01' },
      })
    }) as typeof fetch
    const store = createChat({ live: true, persist: false })
    await store.refreshUsage()
    store.ask('Explain Play')
    await new Promise(resolve => setTimeout(resolve, 5))
    expect(refreshes).toBe(2)
    expect(runs).toHaveLength(2)
    expect(runs[0]).toBeTruthy()
    expect(runs[0]).toBe(runs[1])
    expect(store.getState().threads[0].messages.map(m=>m.text)).toEqual(['Explain Play','One reply'])
    expect(store.getState().usage?.used).toBe(1)
  } finally {
    globalThis.fetch = original
  }
})
