import { createHmac, timingSafeEqual } from 'node:crypto'
import { isIP } from 'node:net'
import { getRequestIP } from '@tanstack/react-start/server'

export function networkKey(request: Request) {
  // Only trust the platform header on Vercel. Local Vite binds to loopback.
  const address =
    process.env.VERCEL === '1'
      ? request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim()
      : (getRequestIP() ?? '127.0.0.1')
  if (!address || !isIP(address)) throw Error('Missing client address')
  return sign('pa-network:' + address.replace(/^::ffff:/, ''))
}

function sign(value: string) {
  const key = process.env.PA_NETWORK_SECRET || (process.env.VERCEL === '1' ? undefined : process.env.DATABASE_URL)
  if (!key) throw Error('Network counter is not configured')
  return createHmac('sha256', key).update(value).digest('hex')
}

// Counts a Discord member's messages without keeping their ID after they unlink or delete the account.
export const memberKey = (discordId: string) => 'member:' + sign('pa-discord:' + discordId)

// A short-lived receipt for the normal app bootstrap. It grants no history access.
export function issueSession(id: string, headers: Headers, secure: boolean) {
  const expires = Date.now() + 86400000
  const mac = sign(`pa-chat:${id}:${expires}`)
  headers.append(
    'Set-Cookie',
    `pa_session=${expires}.${mac}; Path=/api/chat; Max-Age=86400; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`,
  )
}

export function validSession(request: Request, id: string) {
  const receipt = request.headers.get('cookie')?.match(/(?:^|;\s*)pa_session=(\d{13})\.([a-f0-9]{64})(?:;|$)/)
  if (!receipt || Number(receipt[1]) <= Date.now()) return false
  return timingSafeEqual(Buffer.from(receipt[2]), Buffer.from(sign(`pa-chat:${id}:${receipt[1]}`)))
}

export function sameOriginJson(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  const origin = request.headers.get('origin')
  return (
    (!site || site === 'same-origin') &&
    (!origin || origin === new URL(request.url).origin) &&
    request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'application/json'
  )
}
