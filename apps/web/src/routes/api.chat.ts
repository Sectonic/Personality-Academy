import { identity } from '../server/identity'
import { discordStanding } from '../server/discord'
import { filesReady, ownsFiles } from '../server/files'
import { chatMode } from '../server/provider'
import { readBody, rate, slowDown, AdmissionError } from '../server/guards'
import { z } from 'zod'
import { startRun } from '../server/run'
import { readRun } from '../server/chats'
import { networkKey, sameOriginJson, validSession } from '../server/network'
import { createFileRoute } from '@tanstack/react-router'
import { chatProblems, readConversation } from '../server/turn'
import type { ChatProblem } from '../server/turn'
import { maxChatBody } from '../attachments'
import { usage, allowance, visitor } from '../server/quota'

const refuse = (problem: ChatProblem, headers: Headers) =>
  Response.json({ error: chatProblems[problem].error, code: problem }, { status: chatProblems[problem].status, headers })
// Postgres: a row with this key is already there.
const duplicate = (error: unknown) => error instanceof Error && 'code' in error && error.code === '23505'

export const Route = createFileRoute('/api/chat')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const burst = await rate(networkKey(request), 'polling')
        if (!burst.allowed) return slowDown(burst.seconds)
        const run = z.uuid().safeParse(new URL(request.url).searchParams.get('run'))
        if (!run.success) return new Response(null, { status: 400 })
        const headers = new Headers()
        const result = await readRun(await visitor(request, headers), run.data)
        return Response.json(result, { status: result ? 200 : 404, headers })
      },
      POST: async ({ request }) => {
        if (!sameOriginJson(request))
          return new Response(null, { status: 403 })
        const network = networkKey(request)
        const headers = new Headers()
        const { id, user, email } = await identity(request, headers)
        const burst = await rate(network, 'chat', id)
        if (!burst.allowed) return slowDown(burst.seconds)
        if (!validSession(request, id)) return Response.json({ error: 'Please refresh your session.' }, { status: 401, headers })
        const sent = await readBody(request, maxChatBody)
        if ('problem' in sent) return refuse(sent.problem === 'large' ? 'too_large' : 'invalid_request', headers)
        const read = readConversation(sent.value)
        if ('problem' in read) return refuse(read.problem, headers)
        const { body } = read
        if (chatMode() === 'local') return Response.json({ error: 'Chat is not configured on this server.' }, { status: 503 })
        const files = body.messages.flatMap((message) => message.attachments ?? [])
        if (body.messages.at(-1)!.attachments && (chatMode() !== 'gemini' || !filesReady())) return refuse('no_files', headers)
        if (files.length && !(await ownsFiles(id, files.map((file) => file.path)))) return refuse('bad_file', headers)
        // One id for the turn and what it cost.
        const run = z.uuid().catch(() => crypto.randomUUID()).parse(request.headers.get('X-PA-Run'))
        const { standing: discord, member } = await discordStanding(user)
        let result
        try {
          result = await usage(id, network, true, new Date(), run, allowance(!!email, discord), member)
        } catch (error) {
          if (duplicate(error)) return Response.json({ error: 'That message was already sent. Refresh to see its reply.' }, { status: 409, headers })
          if (!(error instanceof AdmissionError)) throw error
          const busy = error.kind === 'busy'
          return Response.json({ error: busy ? 'Please wait for another reply to finish.' : 'The daily AI budget has been reached. Please try again tomorrow.' }, { status: 429, headers })
        }
        if (!result.allowed) {
          headers.set('Retry-After', new Date(result.usage.resetAt).toUTCString())
          return Response.json({ ...result.usage, discord }, { status: 429, headers })
        }
        headers.set('Content-Type', 'application/x-ndjson; charset=utf-8')
        headers.set('X-PA-Used', String(result.usage.used))
        headers.set('X-PA-Limit', String(result.usage.limit))
        headers.set('X-PA-Reset', result.usage.resetAt)
        return new Response(await startRun(id, run, body, network, { email, discord, usage: result.usage }), { headers })
      },
    },
  },
})
