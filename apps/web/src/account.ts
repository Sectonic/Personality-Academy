export function returnPath(value: unknown) {
  return typeof value === 'string' && /^\/app(?:\/[\w-]+)?$/.test(value) ? value : '/app'
}

export function accountLink(register: boolean | 'forgot' = false) {
  return (
    '/account?' +
    new URLSearchParams({
      mode: register === 'forgot' ? 'forgot' : register ? 'signup' : 'login',
      back: returnPath(typeof location === 'undefined' ? '' : location.pathname),
    })
  )
}

const oauthErrors: Record<string, string> = {
  access_denied: 'You cancelled before finishing. Nothing was changed.',
  email_not_verified: 'Verify your email address in Discord, then try again.',
  email_not_found: 'Your Discord account has no email address. Add and verify one in Discord, then try again.',
  account_not_linked: 'You already have an account with this email. Log in to it, then connect Discord in Settings.',
  account_already_linked_to_different_user: 'That Discord account is already connected to another Personality Academy account.',
  state_mismatch: 'That link expired. Please try again.',
}

// The code a provider or the server adds to the address after a failed attempt. Never show it as is.
export function oauthError(code: unknown) {
  if (typeof code !== 'string' || !code) return ''
  return Object.hasOwn(oauthErrors, code) ? oauthErrors[code] : 'That didn’t work. Please try again in a moment.'
}

export async function post(path: string, data: object = {}) {
  const res = await fetch('/api/auth/' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw Error(res.status === 409 ? 'pending' : (body.code ?? 'unavailable'))
  return body
}

export function changeSession(destination: string) {
  try {
    localStorage.removeItem('pa:lessons:v1')
    localStorage.removeItem('pa:lessons:v1:last')
    localStorage.setItem('pa:session-change', String(Date.now()))
  } catch {
    /* Private browsing */
  }
  location.replace(returnPath(destination))
}
