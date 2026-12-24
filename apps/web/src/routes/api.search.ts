import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { rate, readJson, slowDown } from '../server/guards'
import { logServerError } from '../server/log'
import { networkKey, sameOriginJson } from '../server/network'
import { visitor } from '../server/quota'
import { readQuery, traceQuery } from '../server/read-query'
import { wanted } from '../entry'
import { QUERY_MAX } from '../type-query'

const body = z.object({
  q: z.string().trim().min(1).max(QUERY_MAX),
  // Present to ask which words these filters came from, once they are known.
  trace: z.array(wanted).min(1).max(12).optional(),
}).strict()

// What a query typed into Type Search asks for. The people themselves come from /api/people.
export const Route = createFileRoute('/api/search')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!sameOriginJson(request)) return new Response(null, { status: 403 })
        const headers = new Headers()
        const burst = await rate(networkKey(request), 'reading', await visitor(request, headers))
        if (!burst.allowed) return slowDown(burst.seconds)
        const asked = body.safeParse(await readJson(request))
        if (!asked.success) return Response.json({ error: 'Invalid search' }, { status: 400 })
        const { q, trace } = asked.data
        try {
          return Response.json(trace ? await traceQuery(q, trace, request.signal) : await readQuery(q, request.signal), { headers })
        } catch (error) {
          // Someone who typed on has already asked again.
          if (request.signal.aborted) return new Response(null, { status: 499 })
          logServerError('[search] reading failed', error)
          return Response.json({ error: 'Search is unavailable' }, { status: 502 })
        }
      },
    },
  },
})
