import { PEOPLE, PERSON_IDS } from '../ops'
import { visitor } from '../server/quota'
import { readJson, rate, slowDown } from '../server/guards'
import { networkKey, sameOriginJson } from '../server/network'
import { createFileRoute } from '@tanstack/react-router'
import { pagination, search } from '../server/people'

export const Route = createFileRoute('/api/people')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const params = new URL(request.url).searchParams
        const id = PERSON_IDS.find((key) => key === params.get('featured'))
        if (!id) return new Response(null, { status: 404 })
        const { name } = PEOPLE[id]
        const person = (await search({ name }, 0, 4)).people.find((p) => p.name === name)
        const size = params.get('size')
        const photo =
          (size === 'card' ? person?.cardPhoto : size === 'thumb' ? person?.thumbPhoto : null) ?? person?.photo
        return photo
          ? new Response(null, {
              status: 302,
              headers: { Location: photo, 'Cache-Control': 'public, max-age=300, s-maxage=86400' },
            })
          : new Response(null, { status: 404 })
      },
      POST: async ({ request }) => {
        if (!sameOriginJson(request)) return new Response(null, { status: 403 })
        const headers = new Headers()
        const burst = await rate(networkKey(request), 'people', await visitor(request, headers))
        if (!burst.allowed) return slowDown(burst.seconds)
        const result = pagination.safeParse(await readJson(request))
        if (!result.success) return Response.json({ error: 'Invalid search' }, { status: 400 })
        const { query, selection, wishes, offset, recent } = result.data
        return Response.json(await search(query, offset, 12, recent, selection, wishes), { headers })
      },
    },
  },
})
