import { identity } from '../server/identity'
import { enabled } from '../server/auth'
import { discordStanding } from '../server/discord'
import { rate, slowDown } from '../server/guards'
import { issueSession, networkKey } from '../server/network'
import { createFileRoute } from '@tanstack/react-router'
import { usage, allowance } from '../server/quota'

export const Route = createFileRoute('/api/usage')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const network = networkKey(request)
        const burst = await rate(network, 'history')
        if (!burst.allowed) return slowDown(burst.seconds)
        const headers = new Headers()
        const { id, user, email } = await identity(request, headers)
        const { standing: discord, member } = await discordStanding(user)
        const result = await usage(id, network, false, new Date(), undefined, allowance(!!email, discord), member)
        issueSession(id, headers, new URL(request.url).protocol === 'https:')
        return Response.json({ ...result.usage, accounts: enabled, email, discord }, { headers })
      },
    },
  },
})
