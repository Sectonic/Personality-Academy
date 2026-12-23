import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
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
  // The chat on screen, which may keep an earlier type than the account has now.
  const thread = z.uuid().safeParse(new URL(request.url).searchParams.get('thread')).data
  if (request.method === 'GET') return Response.json(await readSavedType(id, thread), { headers })
  const change = savedTypeEdit.safeParse(await readJson(request))
  if (!change.success) return new Response(null, { status: 400, headers })
  return Response.json(await editSavedType(id, change.data, thread), { headers })
}

export const Route = createFileRoute('/api/type')({ server: { handlers: { GET: handle, POST: handle } } })
