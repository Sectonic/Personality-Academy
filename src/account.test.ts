import { expect, test } from 'bun:test'
import { returnPath } from './account'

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
