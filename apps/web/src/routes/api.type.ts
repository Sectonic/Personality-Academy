import { createFileRoute } from '@tanstack/react-router'
import { readJson, rate, slowDown } from '../server/guards'
import { identity } from '../server/identity'
import { networkKey, sameOriginJson } from '../server/network'
import { editSavedType, readSavedType, savedTypeEdit } from '../server/saved-type'

async function handle({ request }: { request: Request }) {
  if (request.method === 'POST' && !sameOriginJson(request)) return new Response(null, { status: 403 })
  const burst = await rate(networkKey(request), 'history')
  if (!burst.allowed) return slowDown(burst.seconds)
  const headers = new Headers()
  const { id, email } = await identity(request, headers)
  if (!email) return new Response(null, { status: 401, headers })
  if (request.method === 'GET') return Response.json({ saved: await readSavedType(id) }, { headers })
  const change = savedTypeEdit.safeParse(await readJson(request))
  if (!change.success) return new Response(null, { status: 400, headers })
  return Response.json({ saved: await editSavedType(id, change.data) }, { headers })
}

export const Route = createFileRoute('/api/type')({ server: { handlers: { GET: handle, POST: handle } } })
