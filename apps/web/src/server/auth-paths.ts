import { returnPath } from '../account'

type Providers = { email: boolean; google: boolean; discord: boolean }

// The only Better Auth endpoints reachable from outside, and the sign-in method each one needs.
const forwarded: Record<string, keyof Providers | 'any'> = {
  'GET get-session': 'any',
  'GET callback/google': 'google',
  'GET callback/discord': 'discord',
  'POST sign-in/social': 'any',
  'POST sign-out': 'any',
  'POST link-social': 'discord',
  'POST sign-up/email': 'email',
  'POST sign-in/email': 'email',
  'POST email-otp/verify-email': 'email',
  'POST email-otp/send-verification-otp': 'email',
  'POST email-otp/request-password-reset': 'email',
  'POST email-otp/reset-password': 'email',
}

export function forwards(method: string, path: string, providers: Providers) {
  const key = method + ' ' + path
  const needs = Object.hasOwn(forwarded, key) ? forwarded[key] : undefined
  return needs === 'any' || (!!needs && providers[needs])
}

// Better Auth's link endpoint also accepts tokens, scopes and extra provider parameters. The browser
// only chooses the app page to come back to. Everything else is written here.
export function linkRequest(request: Request, back: unknown) {
  const headers = new Headers(request.headers)
  headers.delete('content-length')
  const callbackURL = returnPath(back) + '?settings=discord'
  return new Request(request.url, {
    method: 'POST',
    headers,
    body: JSON.stringify({ provider: 'discord', callbackURL, errorCallbackURL: callbackURL, disableRedirect: true }),
  })
}
