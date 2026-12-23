import { waitUntil } from '@vercel/functions'
import type { Visual } from '../script'
import { respond } from './agent'
import { type ChatEvent, type Conversation, type Viewer } from './turn'
import { editSavedType, typeForChat } from './saved-type'
import { beginTurn, withDetails } from './chats'
import { costMeter, settle } from './guards'
import { db } from './db'
import { logServerError } from './log'

// `run` names the turn and its row in ai_spend, so the two join one to one.
// Only the response subscriber belongs to the HTTP connection. The worker keeps
// reading the model stream until it finishes, the lease expires, or the user presses Stop.
export async function startRun(visitor: string, run: string, body: Conversation, network: string, { email, ...known }: Pick<Viewer, 'discord' | 'usage'> & { email?: string } = {}) {
  const question = body.messages.at(-1)!
  const save = await beginTurn(visitor, body.threadId, question.content, run, body.entry, question.attachments)
  // The chat exists by now, so it can keep the saved type it starts with.
  const saved = await typeForChat({ id: visitor, email }, body.threadId)
  const viewer: Viewer = {
    ...known,
    saved,
    // Only an account can hold a type. Without this the assistant has no way to write one.
    ...(email && saved && { editType: (change) => editSavedType(visitor, change, body.threadId) }),
  }
  const stop = new AbortController()
  const sql = db()
  const visuals: Visual[] = []
  let steps: string[] = []
  let text = ''
  let dirty = false
  let checking = false
  async function checkpoint() {
    if (checking) return
    checking = true
    const write = dirty
    dirty = false
    try {
      const rows = write
        ? await sql`update chat_turn set answer=${text},${withDetails({ steps })},visual=${sql.json(visuals)}
            where visitor=${visitor} and run_id=${run} and running_until>now() returning id`
        : await sql`select id from chat_turn where visitor=${visitor} and run_id=${run} and running_until>now()`
      if (!rows.length) stop.abort()
    } catch (error) {
      dirty = true // retry the snapshot on the next tick
      logServerError('[chat] checkpoint failed', error, { route: '/api/chat' })
    } finally {
      checking = false
    }
  }

  let detached = false
  return new ReadableStream<Uint8Array>({
    cancel() { detached = true },
    start(controller) {
      const interval = setInterval(checkpoint, 1200)
      const meter = costMeter()
      let complete = false
      const reader = respond(body, stop.signal, save, { visitor, run, network, meter }, viewer).getReader()
      const decoder = new TextDecoder()
      async function pump() {
        try {
          for (;;) {
            const { value, done } = await reader.read()
            if (done) break
            // respond enqueues exactly one complete event per chunk.
            const event: ChatEvent = JSON.parse(decoder.decode(value))
            if ('done' in event) complete = true
            if ('reset' in event) { text = ''; visuals.length = 0; steps = []; dirty = true }
            if ('steps' in event) { steps = event.steps; dirty = true }
            if ('text' in event) { text += event.text; dirty = true }
            if ('visual' in event) { visuals.push(event.visual); dirty = true }
            if (!detached) controller.enqueue(value)
          }
          if (!detached) controller.close()
        } catch (error) {
          logServerError('[chat] stream failed', error, { route: '/api/chat' })
          if (!detached) controller.error(error)
          await save({ text: 'The connection was interrupted. Please try again.', status: 'error' })
        } finally {
          clearInterval(interval)
          reader.releaseLock()
          // Detached clients still pay for work. On accounting failure retain the reservation.
          await settle(run, meter.charge(complete && !stop.signal.aborted))
            .catch((error) => logServerError('[chat] reservation retained', error, { route: '/api/chat' }))
        }
      }
      waitUntil(pump())
    },
  })
}
