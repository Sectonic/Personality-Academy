import { expect, test } from 'bun:test'
import { contentSecurityPolicy } from './security'

test('production CSP keeps first-party analytics scripts and beacons available', () => {
  const policy = contentSecurityPolicy('test-nonce', false)
  expect(policy).toContain("script-src 'self' 'nonce-test-nonce'")
  expect(policy).toContain("connect-src 'self'")
  expect(policy).not.toContain('va.vercel-scripts.com')
  expect(policy).not.toMatch(/script-src[^;]*unsafe-inline/)
  expect(policy).not.toContain('strict-dynamic')
  expect(policy).toContain("font-src 'self' data:")
  expect(policy).toContain("style-src 'self' 'unsafe-inline'")
})

test('development CSP allows the analytics debug script host', () => {
  const policy = contentSecurityPolicy('test-nonce', true)
  expect(policy).toContain("script-src 'self' 'unsafe-inline' https://va.vercel-scripts.com")
  expect(policy).toContain("connect-src 'self' https://vercel.com/api/blob/ ws: wss:")
})
