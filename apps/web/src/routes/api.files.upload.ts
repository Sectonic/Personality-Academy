import { createFileRoute } from '@tanstack/react-router'
import { filesReady, uploadToken } from '../server/files'
import { rate, readJson, slowDown } from '../server/guards'
import { networkKey, sameOriginJson } from '../server/network'
import { visitor } from '../server/quota'

// Where `upload` from @vercel/blob/client asks for its token. It gives one only for an upload that
// `/api/files` approved for this same visitor a moment ago.
export const Route = createFileRoute('/api/files/upload')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!sameOriginJson(request)) return new Response(null, { status: 403 })
        const burst = await rate(networkKey(request), 'files')
        if (!burst.allowed) return slowDown(burst.seconds)
        const headers = new Headers()
        const id = await visitor(request, headers)
        if (!filesReady()) return new Response(null, { status: 503, headers })
        const token = await uploadToken(request, id, await readJson(request))
        return token ? Response.json(token, { headers }) : new Response(null, { status: 403, headers })
      },
    },
  },
})
