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

// Names a visitor's files in storage without exposing their id, which is what lets a guest in.
export const fileOwner = (id: string) => sign('pa-files:' + id).slice(0, 32)

// Proof that this server approved one upload: whose, where, what and how large, until when.
export type Upload = { path: string; mediaType: string; size: number; expires: number }
export const uploadReceipt = ({ path, mediaType, size, expires }: Upload) => sign(`pa-upload:${path}:${mediaType}:${size}:${expires}`)
export const validReceipt = (upload: Upload, receipt: string) =>
  upload.expires > Date.now() && /^[a-f0-9]{64}$/.test(receipt) && timingSafeEqual(Buffer.from(receipt), Buffer.from(uploadReceipt(upload)))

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
