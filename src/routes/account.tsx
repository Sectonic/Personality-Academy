import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { privateHeaders, unlisted } from '../seo'
import { changeSession, post, returnPath } from '../account'
import { Aurora } from '../Aurora'
import { Icon, button } from '../ui'

export const Route = createFileRoute('/account')({
  validateSearch: (s) => ({ back: returnPath(s.back), mode: String(s.mode ?? '') }),
  headers: () => privateHeaders,
  head: () => ({ meta: [{ name: 'robots', content: unlisted }, { title: 'Account | Personality Academy' }] }),
  component: Account,
})

const titles = {
  signup: 'Create account',
  login: 'Welcome back',
  verify: 'Check your email',
  forgot: 'Reset your password',
  reset: 'Choose a new password',
  finish: 'Saving your progress',
}
const field =
  'w-full rounded-2xl bg-abyss/40 border border-sky/20 px-4 py-3 text-base text-ice placeholder:text-haze focus:border-sky transition-colors hover:border-sky/40'
const secondary = 'min-h-11 text-sm font-semibold text-sky transition-colors hover:text-ice'
function Account() {
  const { back, mode } = Route.useSearch()
  const [step, setStep] = useState<keyof typeof titles>(mode === 'finish' || mode === 'signup' ? mode : 'login')
  const [providers, configure] = useState<Record<string, boolean>>()
  const [email, address] = useState('')
  const [busy, waiting] = useState(false)
  const [error, fail] = useState('')
  const [note, notify] = useState('')
  const start = step === 'signup' || step === 'login'
  const code = step === 'verify' || step === 'reset'
  const signup = step === 'signup'
  const go = (next: keyof typeof titles) => {
    fail('')
    notify('')
    setStep(next)
  }
  async function finish() {
    go('finish')
    for (;;) {
      try {
        const { redirects } = await post('finish')
        const id = redirects[back.slice(5)]
        changeSession(id ? '/app/' + id : back)
        return
      } catch (e) {
        if (!(e instanceof Error && e.message === 'pending')) throw e
        notify('Waiting for your reply to finish…')
        await new Promise((resolve) => setTimeout(resolve, 2000))
      }
    }
  }
  useEffect(() => {
    if (mode === 'finish') {
      void run(finish)
      return
    }
    fetch('/api/auth/providers')
      .then((r) => r.json())
      .then(configure)
      .catch(() => configure({}))
  }, [])
  async function run(action: () => Promise<void>) {
    waiting(true)
    fail('')
    notify('')
    try {
      await action()
    } catch (e) {
      if (e instanceof Error && e.message === 'EMAIL_NOT_VERIFIED') {
        go('verify')
        await resend().catch(() => fail('Please request a new code.'))
      } else
        fail(
          e instanceof Error && e.message === 'INVALID_EMAIL_OR_PASSWORD'
            ? 'Check your email and password.'
            : code
              ? 'Check the code or request a new one.'
              : 'That didn’t work. Please try again in a moment.',
        )
    } finally {
      waiting(false)
    }
  }
  async function resend() {
    await post(step === 'reset' ? 'email-otp/request-password-reset' : 'email-otp/send-verification-otp', {
      email,
      type: 'email-verification',
    })
    notify('Check your inbox for a fresh code.')
  }
  async function submit(data: FormData) {
    const password = data.get('password'),
      otp = data.get('otp')
    if (signup) {
      await post('sign-up/email', { name: 'Learner', email, password })
      go('verify')
    } else if (step === 'forgot') {
      await post('email-otp/request-password-reset', { email })
      go('reset')
    } else if (step === 'reset') {
      await post('email-otp/reset-password', { email, otp, password })
      go('login')
      notify('Password updated. Log in to continue.')
    } else {
      if (step === 'verify') await post('email-otp/verify-email', { email, otp })
      else await post('sign-in/email', { email, password })
      await finish()
    }
  }
  return (
    <main className="relative isolate grid min-h-dvh place-items-center overflow-clip bg-linear-[180deg,var(--color-night)_0,var(--color-abyss)_900px] px-4 py-6 text-ice">
      <Aurora />
      <section className="surface-glass relative grid w-full max-w-[416px] animate-rise gap-4 rounded-[30px] px-6 pt-11 pb-5 sm:px-9 sm:pt-12 sm:pb-6">
        <a
          href={back}
          aria-label="Back to app"
          className="absolute top-2 left-3 flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-mist transition-colors hover:text-ice sm:top-3 sm:left-4"
        >
          <Icon name="arrow" className="size-4 rotate-180" />
          Back
        </a>
        <img src="/logo.svg" alt="Personality Academy" width="56" height="56" className="size-14 justify-self-center" />
        <h1 className="mb-1 text-center text-[32px]/10 font-bold tracking-[-0.045em]">{titles[step]}</h1>
        {code && <p className="break-words text-mist">Enter the six-digit code sent to {email}.</p>}
        {step === 'finish' ? (
          error && (
            <button className={button.primary} disabled={busy} onClick={() => run(finish)}>
              Try again
            </button>
          )
        ) : (
          <>
            {start &&
              ['google', 'discord']
                .filter((p) => providers?.[p])
                .map((provider) => (
                  <button
                    key={provider}
                    disabled={busy}
                    className="min-h-12 rounded-full border border-sky/30 bg-sky/10 hover:bg-sky/20"
                    onClick={() =>
                      run(async () => {
                        const { url } = await post('sign-in/social', {
                          provider,
                          callbackURL: '/account?mode=finish&back=' + encodeURIComponent(back),
                          disableRedirect: true,
                        })
                        if (!url) throw Error('Sign-in unavailable')
                        location.assign(url)
                      })
                    }
                  >
                    Continue with {provider === 'google' ? 'Google' : 'Discord'}
                  </button>
                ))}
            {providers?.email && (
              <form
                key={step}
                className="grid gap-4"
                onSubmit={(e) => {
                  e.preventDefault()
                  const data = new FormData(e.currentTarget)
                  void run(() => submit(data))
                }}
              >
                {!code && (
                  <label className="grid gap-2 text-sm font-semibold text-mist">
                    Email
                    <input
                      className={field}
                      required
                      type="email"
                      placeholder="you@example.com"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => address(e.target.value)}
                    />
                  </label>
                )}
                {code && (
                  <label className="grid gap-2 text-sm font-semibold text-mist">
                    Verification code
                    <input
                      className={field + ' tracking-[.4em]'}
                      name="otp"
                      required
                      pattern="[0-9]{6}"
                      maxLength={6}
                      inputMode="numeric"
                      autoComplete="one-time-code"
                    />
                  </label>
                )}
                {(start || step === 'reset') && (
                  <div className="relative grid gap-2 text-sm font-semibold text-mist">
                    <label htmlFor="password">Password</label>
                    {step === 'login' && (
                      <button
                        type="button"
                        className={secondary + ' absolute right-0 -top-3 text-[13px]'}
                        onClick={() => go('forgot')}
                      >
                        Forgot password?
                      </button>
                    )}
                    <input
                      className={field}
                      id="password"
                      name="password"
                      type="password"
                      required
                      minLength={10}
                      maxLength={128}
                      placeholder={step === 'login' ? 'Enter your password' : 'At least 10 characters'}
                      autoComplete={step === 'login' ? 'current-password' : 'new-password'}
                    />
                  </div>
                )}
                <button disabled={busy} className={button.primary + ' mt-2 min-h-12'}>
                  {busy
                    ? 'One moment…'
                    : signup
                      ? 'Create free account'
                      : step === 'login'
                        ? 'Log in'
                        : step === 'forgot'
                          ? 'Send code'
                          : step === 'reset'
                            ? 'Update password'
                            : 'Verify email'}
                </button>
                {code && (
                  <button type="button" disabled={busy} className={secondary} onClick={() => run(resend)}>
                    Send another code
                  </button>
                )}
                <button type="button" className={secondary} onClick={() => go(step === 'login' ? 'signup' : 'login')}>
                  {step === 'login' ? (
                    <>
                      <span className="font-medium text-mist">New here? </span>Create account
                    </>
                  ) : signup ? (
                    <>
                      <span className="font-medium text-mist">Already registered? </span>Log in
                    </>
                  ) : (
                    'Back to login'
                  )}
                </button>
              </form>
            )}
            {providers && !Object.values(providers).some(Boolean) && <p>Sign-in is unavailable right now.</p>}
          </>
        )}
        <div role="status" className="text-center text-sm text-mist empty:hidden">
          {error || note}
        </div>
      </section>
    </main>
  )
}
