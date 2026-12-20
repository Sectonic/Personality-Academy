import { betterAuth } from 'better-auth'
import { emailOTP } from 'better-auth/plugins/email-otp'
import { Pool } from 'pg'
import { createHash } from 'node:crypto'

const env = process.env
const sink =
  env.NODE_ENV !== 'production' && !env.VERCEL && /^http:\/\/localhost:\d+$/.test(env.BETTER_AUTH_URL ?? '')
    ? env.PA_AUTH_TEST_DIR
    : undefined
const email = !!(sink || (env.RESEND_API_KEY && env.RESEND_FROM))
const google = env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
const discord = env.DISCORD_CLIENT_ID && env.DISCORD_CLIENT_SECRET
export const providers = { email, google: !!google, discord: !!discord }
export const enabled = !!(env.BETTER_AUTH_SECRET && env.BETTER_AUTH_URL && (email || google || discord))

export function createAuth() {
  if (!env.DATABASE_URL || !env.BETTER_AUTH_SECRET || !env.BETTER_AUTH_URL) throw Error('Missing account configuration')
  return betterAuth({
    baseURL: env.BETTER_AUTH_URL,
    secret: env.BETTER_AUTH_SECRET,
    database: new Pool({ connectionString: env.DATABASE_URL, max: 3, allowExitOnIdle: true }),
    user: { modelName: 'pa_user' },
    account: { modelName: 'pa_login' },
    session: { modelName: 'pa_auth_session' },
    verification: { modelName: 'pa_verification' },
    advanced: { ipAddress: { ipAddressHeaders: ['x-vercel-forwarded-for'] } },
    rateLimit: { enabled: true, storage: 'database', modelName: 'pa_auth_rate', max: 50, window: 60 },
    emailAndPassword: {
      enabled: email,
      requireEmailVerification: true,
      minPasswordLength: 10,
      revokeSessionsOnPasswordReset: true,
    },
    emailVerification: { sendOnSignUp: true, autoSignInAfterVerification: true },
    socialProviders: {
      ...(google && { google: { clientId: env.GOOGLE_CLIENT_ID!, clientSecret: google } }),
      ...(discord && { discord: { clientId: env.DISCORD_CLIENT_ID!, clientSecret: discord } }),
    },
    plugins: [
      emailOTP({
        overrideDefaultEmailVerification: true,
        expiresIn: 600,
        allowedAttempts: 5,
        storeOTP: 'hashed',
        async sendVerificationOTP({ email, otp, type }) {
          if (sink) {
            const { writeFile } = await import('node:fs/promises')
            await writeFile(sink + '/' + createHash('sha256').update(email).digest('hex'), otp, { mode: 0o600 })
            return
          }
          const { Resend } = await import('resend')
          const heading = type === 'forget-password' ? 'Reset your password' : 'Verify your email'
          const note = 'This code expires in 10 minutes. If you didn’t request it, you can ignore this email.'
          const { error } = await new Resend(env.RESEND_API_KEY).emails.send({
            from: env.RESEND_FROM!,
            to: email,
            subject: heading + ' | Personality Academy',
            text: heading + ': ' + otp + '. ' + note,
            html: `<div style="background:#0b1531;color:#edf5ff;font:16px Arial;padding:36px;border-radius:24px;max-width:460px;margin:auto"><b style="color:#a3ceff">Personality Academy</b><h1 style="font-size:26px">${heading}</h1>Enter this code in the app.<p style="letter-spacing:8px;font:bold 36px monospace">${otp}</p><p style="color:#bbcae4">${note}</p></div>`,
          })
          if (error) throw Error('Could not deliver verification code')
        },
      }),
    ],
  })
}
let instance: ReturnType<typeof createAuth> | undefined
export const auth = () => (instance ??= createAuth())
