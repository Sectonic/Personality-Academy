import { setResponseHeaders } from '@tanstack/react-start/server'

export function browserPolicy() {
  const nonce = crypto.randomUUID()
  const policy = [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: https:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    `frame-src 'self' https://www.youtube-nocookie.com`,
    `connect-src 'self'${import.meta.env.DEV ? ' ws: wss:' : ''}`,
    `script-src 'self' ${import.meta.env.DEV ? "'unsafe-inline'" : "'nonce-" + nonce + "'"}`,
  ]
  setResponseHeaders(
    new Headers({
      'Content-Security-Policy': policy.join('; '),
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
      'Referrer-Policy': 'no-referrer',
    }),
  )
  return nonce
}
