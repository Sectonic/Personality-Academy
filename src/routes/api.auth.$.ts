import { createFileRoute } from '@tanstack/react-router'
import { auth, enabled, providers } from '../server/auth'
import { claim, identity, deleteAccount } from '../server/identity'
import { sameOriginJson } from '../server/network'

async function handle({ request }: { request: Request }) {
  const path = new URL(request.url).pathname.slice('/api/auth/'.length)
  const headers = new Headers({ 'Cache-Control': 'private, no-store' })
  if (path === 'providers') return Response.json(enabled ? providers : {}, { headers })
  if (!enabled) return new Response(null, { status: 404 })
  if (request.method === 'POST') {
    if (!sameOriginJson(request)) return new Response(null, { status: 403 })
    if (path === 'delete-account') {
      const session = await auth().api.getSession({ headers: request.headers, query: { disableRefresh: true } })
      if (!session?.user.emailVerified) return new Response(null, { status: 401 })
      const body = await request.json().catch(() => null)
      if (body?.confirm !== true) return new Response(null, { status: 400 })
      if (body.email !== session.user.email || !(await deleteAccount(session.user.id, session.session.id)))
        return Response.json({ code: 'REAUTH' }, { status: 403, headers })
      // Better Auth expires its cookies even when the underlying session has already been deleted.
      return auth().api.signOut({ headers: request.headers, asResponse: true })
    }
    if (path === 'finish') {
      const user = await identity(request, headers)
      if (!user.email) return new Response(null, { status: 401 })
      try {
        const redirects = await claim(user)
        headers.append('Set-Cookie', 'pa_visitor=; Max-Age=0; HttpOnly; Path=/; SameSite=Lax')
        return Response.json({ redirects }, { headers })
      } catch (error) {
        if (error instanceof Error && error.message === 'reply-pending') return new Response(null, { status: 409 })
        throw error
      }
    }
    if (
      ![
        'sign-up/email',
        'sign-in/email',
        'sign-in/social',
        'sign-out',
        'email-otp/verify-email',
        'email-otp/send-verification-otp',
        'email-otp/request-password-reset',
        'email-otp/reset-password',
      ].includes(path)
    )
      return new Response(null, { status: 404 })
  } else if (!['callback/google', 'callback/discord', 'get-session'].includes(path))
    return new Response(null, { status: 404 })
  if (!providers.email && (path.startsWith('email-otp/') || path.endsWith('/email')))
    return new Response(null, { status: 404 })
  const response = await auth().handler(request)
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}
export const Route = createFileRoute('/api/auth/$')({ server: { handlers: { GET: handle, POST: handle } } })
