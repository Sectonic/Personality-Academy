import { createFileRoute } from '@tanstack/react-router'
import { directoryOverview } from '../server/analytics'
import { rate, slowDown } from '../server/guards'
import { networkKey, sameOriginJson } from '../server/network'
import { visitor } from '../server/quota'

export const Route = createFileRoute('/api/overview')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!sameOriginJson(request)) return new Response(null, { status: 403 })
        const headers = new Headers({ 'Cache-Control': 'private, no-store' })
        const burst = await rate(networkKey(request), 'analytics', await visitor(request, headers))
        if (!burst.allowed) return slowDown(burst.seconds)
        const charts = await directoryOverview()
        return Response.json({ charts }, { headers })
      },
    },
  },
})
