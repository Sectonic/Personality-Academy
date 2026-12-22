import { expect, test } from 'bun:test'
import { missingRouteAction } from './missing'

test('unknown page routes redirect home while API and insights paths stay missing', () => {
  expect(missingRouteAction('/does-not-exist')).toBe('redirect')
  expect(missingRouteAction('/app/learn/extra')).toBe('redirect')
  expect(missingRouteAction('/account/settings')).toBe('redirect')
  expect(missingRouteAction('/api')).toBe('not-found')
  expect(missingRouteAction('/api/missing')).toBe('not-found')
  expect(missingRouteAction('/api/auth/not-allowed')).toBe('not-found')
  expect(missingRouteAction('/_vercel/insights/script.js')).toBe('not-found')
})
