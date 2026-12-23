import { createFileRoute } from '@tanstack/react-router'
import { auth, enabled, providers } from '../server/auth'
import { forwards, linkRequest } from '../server/auth-paths'
import { checkDiscord, discordAccount, unlinkDiscord } from '../server/discord'
import { claim, identity, deleteAccount } from '../server/identity'
import { logServerError } from '../server/log'
import { sameOriginJson } from '../server/network'

async function verifiedSession(request: Request) {
  const session = await auth().api.getSession({ headers: request.headers, query: { disableRefresh: true } })
  return session?.user.emailVerified ? session : null
}

// Signing in and linking succeed whether or not Discord can answer a membership check.
const checkQuietly = (user: string, cooldown?: number) =>
  checkDiscord(user, cooldown).catch((error) => logServerError('[discord] sign-in check failed', error))

async function handle({ request }: { request: Request }) {
  const path = new URL(request.url).pathname.slice('/api/auth/'.length)
  const headers = new Headers({ 'Cache-Control': 'private, no-store' })
  if (path === 'providers') return Response.json(enabled ? providers : {}, { headers })
  if (!enabled) return new Response(null, { status: 404 })
  let forward = request
  if (request.method === 'POST') {
    if (!sameOriginJson(request)) return new Response(null, { status: 403 })
    if (path === 'delete-account') {
      const session = await verifiedSession(request)
      if (!session) return new Response(null, { status: 401 })
      const body = await request.json().catch(() => null)
      if (body?.confirm !== true) return new Response(null, { status: 400 })
      if (body.email !== session.user.email || !(await deleteAccount(session.user.id, session.session.id)))
        return Response.json({ code: 'REAUTH' }, { status: 403, headers })
      // Better Auth expires its cookies even when the underlying session has already been deleted.
      return auth().api.signOut({ headers: request.headers, asResponse: true })
    }
    if (path === 'finish') {
      const user = await identity(request, headers)
      if (!user.user) return new Response(null, { status: 401 })
      try {
        const redirects = await claim(user)
        await checkQuietly(user.user)
        headers.append('Set-Cookie', 'pa_visitor=; Max-Age=0; HttpOnly; Path=/; SameSite=Lax')
        return Response.json({ redirects }, { headers })
      } catch (error) {
        if (error instanceof Error && error.message === 'reply-pending') return new Response(null, { status: 409 })
        throw error
      }
    }
  }
  if (providers.discord && ['GET discord', 'POST discord/check', 'POST discord/unlink'].includes(request.method + ' ' + path)) {
    const user = (await verifiedSession(request))?.user.id
    if (!user) return new Response(null, { status: 401, headers })
    if (path === 'discord/unlink' && !(await unlinkDiscord(user)))
      return Response.json({ code: 'LAST_LOGIN' }, { status: 400, headers })
    const problem = path === 'discord/check' ? await checkDiscord(user, 10) : undefined
    return Response.json({ account: await discordAccount(user), problem }, { headers })
  }
  if (!forwards(request.method, path, providers)) return new Response(null, { status: 404 })
  if (path === 'link-social') {
    if (!(await verifiedSession(request))) return new Response(null, { status: 401 })
    const body = await request.json().catch(() => null)
    forward = linkRequest(request, body?.back)
  }
  const response = await auth().handler(forward)
  const landed = response.headers.get('location')
  if (path === 'callback/discord' && landed?.includes('settings=discord') && !landed.includes('error=')) {
    // A completed link. A new sign-in is checked by `finish` instead.
    const session = await verifiedSession(request)
    if (session) await checkQuietly(session.user.id, 0)
  }
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
export const Route = createFileRoute('/api/auth/$')({ server: { handlers: { GET: handle, POST: handle } } })
