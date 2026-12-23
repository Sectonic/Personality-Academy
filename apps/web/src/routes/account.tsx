import { OTPInput, REGEXP_ONLY_DIGITS } from 'input-otp'
import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { privateHeaders, unlisted } from '../seo'
import { changeSession, oauthError, post, returnPath } from '../account'
import { Aurora } from '../Aurora'
import { DiscordMark, Icon, button } from '../ui'

export const Route = createFileRoute('/account')({
  validateSearch: (s): { back: string; mode: string; error?: string } => ({
    back: returnPath(s.back),
    mode: String(s.mode ?? ''),
    ...(typeof s.error === 'string' && { error: s.error }),
  }),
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
  const { back, mode, error: returned } = Route.useSearch()
  const [step, setStep] = useState<keyof typeof titles>(mode === 'forgot' || mode === 'finish' || mode === 'signup' ? mode : 'login')
  const [providers, configure] = useState<Record<string, boolean>>()
  const otpInput = useRef<HTMLInputElement>(null)
  const [email, address] = useState('')
  const [busy, waiting] = useState(false)
  const [error, fail] = useState(() => oauthError(returned))
  const [note, notify] = useState('')
  const start = step === 'signup' || step === 'login'
  const code = step === 'verify' || step === 'reset'
  const signup = step === 'signup'
  useEffect(() => {
    if (code) otpInput.current?.focus()
  }, [code])
  // A provider's error belongs beside the Discord button, not under the email form.
  const refused = start && !!error && error === oauthError(returned)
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
  const finishLogin = useEffectEvent(() => run(finish))
  useEffect(() => {
    if (mode === 'finish') {
      void finishLogin()
      return
    }
    if (mode === 'forgot') {
      fetch('/api/auth/get-session')
        .then((r) => r.json())
        .then((session) => address((current) => current || session?.user?.email || ''))
        .catch(() => {})
    }
    fetch('/api/auth/providers')
      .then((r) => r.json())
      .then(configure)
      .catch(() => configure({}))
  }, [mode])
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
    <main className="relative isolate grid min-h-dvh items-end justify-items-center overflow-clip min-[700px]:items-center bg-linear-[180deg,var(--color-night)_0,var(--color-abyss)_900px] pt-[max(1rem,env(safe-area-inset-top))] text-ice min-[700px]:px-4 min-[700px]:py-6">
      <Aurora />
      <section className="surface-glass relative grid w-full justify-items-center rounded-t-[30px] max-[699.98px]:animate-account-sheet min-[700px]:max-w-[416px] min-[700px]:animate-rise min-[700px]:rounded-[30px]">
        <div className="grid min-h-[500px] w-full max-w-[448px] content-start gap-4 px-6 pt-12 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:px-9 min-[700px]:pb-6">
          <a
            href={back}
            aria-label="Back to app"
            className="absolute top-2 left-3 flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-mist transition-colors hover:text-ice sm:top-3 sm:left-4"
          >
            <Icon name="arrow" className="size-4 rotate-180" />
            Back
          </a>
          <img
            src="/logo.svg"
            alt="Personality Academy"
            width="56"
            height="56"
            className="size-14 justify-self-center"
          />
          <h1 className="mb-1 text-center text-[32px]/10 font-bold tracking-[-0.045em]">{titles[step]}</h1>
          {refused && (
            <p role="alert" className="text-center text-sm leading-6 text-mist">
              {error}
            </p>
          )}
          {code && (
            <p className="text-center text-sm leading-6 text-mist">
              Enter the six-digit code sent to{' '}
              <strong className="block break-words font-semibold text-ice">{email}</strong>
            </p>
          )}
          {step === 'finish' ? (
            error && (
              <button className={button.primary} disabled={busy} onClick={() => run(finish)}>
                Try again
              </button>
            )
          ) : (
            <>
              {start && providers?.discord && (
                <button
                  disabled={busy}
                  className={button.ghost + ' min-h-12'}
                  onClick={() =>
                    run(async () => {
                      const { url } = await post('sign-in/social', {
                        provider: 'discord',
                        callbackURL: '/account?mode=finish&back=' + encodeURIComponent(back),
                        errorCallbackURL: '/account?' + new URLSearchParams({ mode: step, back }),
                        disableRedirect: true,
                      })
                      if (!url) throw Error('Sign-in unavailable')
                      location.assign(url)
                    })
                  }
                >
                  <DiscordMark />
                  Continue with Discord
                </button>
              )}
              {start && providers?.email && providers.discord && (
                <p className="flex items-center gap-3 text-sm text-haze before:h-px before:flex-1 before:bg-sky/15 after:h-px after:flex-1 after:bg-sky/15">
                  or use your email
                </p>
              )}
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
                    <div className="grid gap-2">
                      <label htmlFor="otp" className="text-sm font-semibold text-mist">
                        Verification code
                      </label>
                      <OTPInput
                        ref={otpInput}
                        id="otp"
                        name="otp"
                        required
                        pattern={REGEXP_ONLY_DIGITS}
                        minLength={6}
                        maxLength={6}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pasteTransformer={(text) => text.replace(/[\s-]/g, '')}
                        containerClassName="w-full"
                        render={({ slots }) => (
                          <div aria-hidden="true" className="grid w-full grid-cols-6 gap-1.5 sm:gap-2">
                            {slots.map(({ char, isActive, hasFakeCaret }, index) => (
                              <span
                                key={index}
                                className={`grid h-13 place-items-center rounded-xl border text-xl font-semibold text-ice tabular-nums transition-colors ${isActive ? 'border-sky bg-sky/10 ring-2 ring-sky/20' : 'border-sky/25 bg-abyss/40'}`}
                              >
                                {char ??
                                  (hasFakeCaret && <span className="h-6 w-0.5 bg-sky motion-safe:animate-pulse" />)}
                              </span>
                            ))}
                          </div>
                        )}
                      />
                    </div>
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
                        ? 'Sign Up'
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
                  {!code && (
                    <button
                      type="button"
                      className={secondary}
                      onClick={() => go(step === 'login' ? 'signup' : 'login')}
                    >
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
                  )}
                </form>
              )}
              {providers && !providers.email && !providers.discord && <p>Sign-in is unavailable right now.</p>}
            </>
          )}
          <div role="status" className="text-center text-sm text-mist empty:hidden">
            {refused ? '' : error || note}
          </div>
        </div>
      </section>
    </main>
  )
}
