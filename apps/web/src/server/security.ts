import { setResponseHeaders } from '@tanstack/react-start/server'

// Analytics injects /_vercel/insights/script.js without a nonce. Production keeps
// 'self' in script-src and connect-src so that first-party script and beacons load
// while nonce still gates inline scripts. Development loads the debug script from
// va.vercel-scripts.com.
export function contentSecurityPolicy(nonce: string, dev = import.meta.env.DEV) {
  return [
    "default-src 'self'",
    "base-uri 'none'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "img-src 'self' data: blob: https:",
    // Recordings play from this page before they are sent and from our own route after.
    "media-src 'self' blob:",
    "font-src 'self' data:",
    "style-src 'self' 'unsafe-inline'",
    `frame-src 'self' https://www.youtube-nocookie.com`,
    // Attachments go straight from the browser to Vercel Blob.
    `connect-src 'self' https://vercel.com/api/blob/${dev ? ' ws: wss:' : ''}`,
    `script-src 'self' ${dev ? "'unsafe-inline' https://va.vercel-scripts.com" : "'nonce-" + nonce + "'"}`,
  ].join('; ')
}

export function browserPolicy() {
  const nonce = crypto.randomUUID()
  setResponseHeaders(
    new Headers({
      'Content-Security-Policy': contentSecurityPolicy(nonce),
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'DENY',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
      'Referrer-Policy': 'no-referrer',
    }),
  )
  return nonce
}
