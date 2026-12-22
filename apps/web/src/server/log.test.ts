import { expect, test } from 'bun:test'
import { publicError } from './log'

test('public error fields keep name, status and code without leaking secrets', () => {
  const error = Object.assign(new Error('provider unavailable'), { statusCode: 503, code: 'UNAVAILABLE' })
  expect(publicError(error)).toEqual({
    name: 'Error',
    message: 'provider unavailable',
    status: 503,
    code: 'UNAVAILABLE',
  })
  expect(publicError(new Error('Authorization: Bearer secret-token'))).toEqual({ name: 'Error' })
  expect(publicError('plain')).toEqual({ name: 'UnknownError' })
})
