import { accountEmail, codeLifetimeMinutes } from './account-email'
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
    user: {
      modelName: 'pa_user',
      // Discord accounts can hold an address nobody has confirmed. Creating a user from one would let
      // a stranger attach their Discord login to someone else's email before its owner signs up.
      validateUserInfo({ user, source }) {
        if (source.oauth?.providerId === 'discord' && source.action !== 'sign-in' && !user.emailVerified)
          return { error: 'email_not_verified' }
      },
    },
    account: {
      modelName: 'pa_login',
      encryptOAuthTokens: true,
      // Linking starts from a signed-in session, and a Discord email often differs. Discord stays out of
      // trustedProviders, so signing in never joins an existing account through an unverified address.
      accountLinking: { allowDifferentEmails: true },
    },
    // A lost or expired OAuth state has no page of its own to return to.
    onAPIError: { errorURL: env.BETTER_AUTH_URL + '/account?mode=login' },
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
      ...(discord && { discord: { clientId: env.DISCORD_CLIENT_ID!, clientSecret: discord, scope: ['guilds'] } }),
    },
    plugins: [
      emailOTP({
        overrideDefaultEmailVerification: true,
        expiresIn: codeLifetimeMinutes * 60,
        allowedAttempts: 5,
        storeOTP: 'hashed',
        async sendVerificationOTP({ email, otp, type }) {
          if (sink) {
            const { writeFile } = await import('node:fs/promises')
            await writeFile(sink + '/' + createHash('sha256').update(email).digest('hex'), otp, { mode: 0o600 })
            return
          }
          const { Resend } = await import('resend')
          const { error } = await new Resend(env.RESEND_API_KEY).emails.send({
            from: env.RESEND_FROM!,
            to: email,
            ...accountEmail(otp, type === 'forget-password'),
          })
          if (error) throw Error('Could not deliver verification code')
        },
      }),
    ],
  })
}
let instance: ReturnType<typeof createAuth> | undefined
export const auth = () => (instance ??= createAuth())
