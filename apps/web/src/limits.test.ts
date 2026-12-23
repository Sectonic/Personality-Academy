import { expect, test } from 'bun:test'
import type { Usage } from './contracts'
import { limitPrompt } from './limits'
import { allowance, networkPool } from './server/quota'

const usage = (over: Partial<Usage>): Usage => ({ used: 50, limit: 50, resetAt: '2099-01-01', mode: 'gemini', accounts: true, email: 'a@example.test', ...over })

test('guests get 20 messages, accounts 50 and verified Discord members 200', () => {
  expect(allowance(false, undefined, true)).toBe(20)
  expect(allowance(true, undefined, true)).toBe(50)
  expect(allowance(true, 'unlinked', true)).toBe(50)
  expect(allowance(true, 'linked', true)).toBe(50)
  expect(allowance(true, 'verified', true)).toBe(200)
  // Membership means nothing without a signed-in account.
  expect(allowance(false, 'verified', true)).toBe(20)
  // A server with no accounts keeps the original allowance.
  expect(allowance(false, undefined, false)).toBe(50)
})

test('verified members and everyone else on a network do not spend each other’s shared messages', () => {
  expect(networkPool('net', 20)).toEqual({ key: 'net', max: 125 })
  expect(networkPool('net', 50)).toEqual({ key: 'net', max: 125 })
  const member = networkPool('net', 200)
  expect(member.key).not.toBe('net')
  expect(member.max).toBe(500)
})

test('the offer at the limit follows the account and its Discord standing', () => {
  expect(limitPrompt(usage({ email: undefined, used: 20, limit: 20 }))).toBe('signup')
  expect(limitPrompt(usage({ discord: 'unlinked' }))).toBe('connect')
  expect(limitPrompt(usage({ discord: 'linked' }))).toBe('join')
  expect(limitPrompt(usage({ discord: 'verified', used: 200, limit: 200 }))).toBe('community')
  expect(limitPrompt(usage({ discord: 'verified', used: 50, limit: 200 }))).toBe('unlocked')
  // Without Discord configured there is nothing to connect.
  expect(limitPrompt(usage({}))).toBe('community')
  // A new account would share the same spent network. Verified membership would not.
  expect(limitPrompt(usage({ email: undefined, networkBlocked: true }))).toBe('community')
  expect(limitPrompt(usage({ discord: 'unlinked', networkBlocked: true }))).toBe('connect')
  expect(limitPrompt(usage({ discord: 'verified', used: 10, limit: 200, networkBlocked: true }))).toBe('community')
  expect(limitPrompt(null)).toBe('community')
})
