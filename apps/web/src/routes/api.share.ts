import { readJson, rate, slowDown } from '../server/guards'
import { networkKey } from '../server/network'
import { createFileRoute } from '@tanstack/react-router'
import { visitor } from '../server/quota'
import { manageShares, shareEdit } from '../server/sharing'

export const Route = createFileRoute('/api/share')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const burst = await rate(networkKey(request), 'share')
        if (!burst.allowed) return slowDown(burst.seconds)
        const site = request.headers.get('sec-fetch-site')
        if ((site && site !== 'same-origin') || request.headers.get('content-type')?.split(';')[0] !== 'application/json')
          return new Response(null, { status: 403 })
        const edit = shareEdit.safeParse(await readJson(request))
        if (!edit.success) return new Response(null, { status: 400 })
        const headers = new Headers({ 'X-Robots-Tag': 'noindex' })
        const { status, links, personalized, files } = await manageShares(await visitor(request, headers), edit.data)
        return Response.json({ links, personalized, files }, { status, headers })
      },
    },
  },
})
