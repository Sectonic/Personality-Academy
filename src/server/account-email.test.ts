import { expect, test } from 'bun:test'
import { accountEmail } from './account-email'

test('both account emails preserve a copyable code, its purpose and expiry', () => {
  for (const reset of [false, true]) {
    const email = accountEmail('012345', reset)
    const heading = reset ? 'Reset your password' : 'Verify your email'
    expect(email.subject).toContain(heading)
    expect(email.subject).not.toContain('012345')
    for (const body of [email.html, email.text]) {
      expect(body).toContain(heading)
      expect(body.match(/012345/g)).toHaveLength(1)
      expect(body).toContain('10 minutes')
    }
  }
})
