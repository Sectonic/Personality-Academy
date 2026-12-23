import { identity } from '../server/identity'
import { discordStanding } from '../server/discord'
import { chatMode } from '../server/provider'
import { readJson, rate, slowDown, AdmissionError } from '../server/guards'
import { z } from 'zod'
import { startRun } from '../server/run'
import { typeForChat } from '../server/saved-type'
import { readRun } from '../server/chats'
import { networkKey, sameOriginJson, validSession } from '../server/network'
import { createFileRoute } from '@tanstack/react-router'
import { conversation } from '../server/turn'
import { usage, allowance, visitor } from '../server/quota'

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
        const body = conversation.safeParse(await readJson(request, 327680))
        if (!body.success) return Response.json({ error: 'Please send a shorter message (up to 5,000 characters).' }, { status: 400 })
        if (chatMode() === 'local') return Response.json({ error: 'Chat is not configured on this server.' }, { status: 503 })
        const reservation = crypto.randomUUID()
        const { standing: discord, member } = await discordStanding(user)
        let result
        try {
          result = await usage(id, network, true, new Date(), reservation, allowance(!!email, discord), member)
        } catch (error) {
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
        const run = z.uuid().catch(() => crypto.randomUUID()).parse(request.headers.get('X-PA-Run'))
        return new Response(await startRun(id, run, body.data, network, reservation, await typeForChat({ id, email })), { headers })
      },
    },
  },
})
