import { expect, test } from 'bun:test'
import { oauthError, returnPath } from './account'

test('only return to local app pages or conversations', () => {
  for (const path of [
    '/app',
    '/app/learn',
    '/app/search',
    '/app/chart',
    '/app/analytics',
    '/app/' + crypto.randomUUID(),
  ])
    expect(returnPath(path)).toBe(path)
  for (const path of [
    undefined,
    'https://example.com',
    '//example.com',
    '/app/../account',
    '/app/%2e%2e',
    '/app/\\example.com',
    '/account',
  ])
    expect(returnPath(path)).toBe('/app')
})

test('a failed provider sign-in explains itself without echoing the address', () => {
  expect(oauthError(undefined)).toBe('')
  expect(oauthError('access_denied')).toContain('cancelled')
  expect(oauthError('email_not_verified')).toContain('Verify your email address in Discord')
  expect(oauthError('account_already_linked_to_different_user')).toContain('already connected to another')
  for (const code of ['<img src=x>', 'constructor', 'server_error'])
    expect(oauthError(code)).toBe('That didn’t work. Please try again in a moment.')
})
