import { readJson, rate, slowDown } from '../server/guards'
import { networkKey } from '../server/network'
import { createFileRoute } from '@tanstack/react-router'
import { chats, edit, editThread, historyQuery, turns } from '../server/chats'
import { visitor } from '../server/quota'

export const Route = createFileRoute('/api/threads')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const burst = await rate(networkKey(request), 'history')
        if (!burst.allowed) return slowDown(burst.seconds)
        const headers = new Headers()
        const query = historyQuery.safeParse(Object.fromEntries(new URL(request.url).searchParams))
        if (!query.success) return new Response(null, { status: 400 })
        const id = await visitor(request, headers)
        const q = query.data
        return Response.json(
          'thread' in q ? await turns(id, q.thread, q.before) : await chats(id, 'recent' in q ? q.recent : undefined, 'selected' in q ? q.selected : undefined),
          { headers },
        )
      },
      POST: async ({ request }) => {
        const burst = await rate(networkKey(request), 'history')
        if (!burst.allowed) return slowDown(burst.seconds)
        if (request.headers.get('sec-fetch-site') === 'cross-site' || !request.headers.get('content-type')?.startsWith('application/json'))
          return new Response(null, { status: 403 })
        const result = edit.safeParse(await readJson(request))
        if (!result.success) return new Response(null, { status: 400 })
        const headers = new Headers()
        await editThread(await visitor(request, headers), result.data)
        return new Response(null, { status: 204, headers })
      },
    },
  },
})
