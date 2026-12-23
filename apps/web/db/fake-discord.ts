// Stands in for Discord's network API in local checks. Better Auth, the routes and Postgres stay real.
export type FakePerson = { id: string; username: string; email: string | null; verified: boolean; guilds: string[]; avatar?: string }

export const discord = {
  people: new Map<string, FakePerson>(),
  // What Discord does next: answer, rate limit, reject every issued token, refuse to renew, or never renew.
  mode: 'ok' as 'ok' | 'limited' | 'revoked' | 'dead' | 'stalled',
  refreshes: 0,
  guildReads: 0,
}

export function installFakeDiscord() {
  const real = globalThis.fetch
  let issued = 0
  let honored = 0
  const tokens = (id: string) => ({
    access_token: `${id}.${++issued}`,
    refresh_token: `${id}.refresh`,
    token_type: 'Bearer',
    expires_in: 604800,
    scope: 'identify email guilds',
  })
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init)
    const url = new URL(request.url)
    if (url.hostname !== 'discord.com') return real(input, init)
    if (url.pathname === '/api/oauth2/token') {
      const form = new URLSearchParams(await request.text())
      // The application is not a public client, so Discord turns away a request without its secret.
      if (!form.get('client_id') || !form.get('client_secret')) return Response.json({ error: 'invalid_client' }, { status: 401 })
      if (form.get('grant_type') === 'authorization_code' && form.get('redirect_uri') !== process.env.BETTER_AUTH_URL + '/api/auth/callback/discord')
        return Response.json({ error: 'invalid_grant' }, { status: 400 })
      if (form.get('grant_type') === 'refresh_token') {
        discord.refreshes++
        if (discord.mode === 'stalled') return new Promise<Response>(() => {})
        if (discord.mode === 'dead') return Response.json({ error: 'invalid_grant' }, { status: 400 })
        if (discord.mode === 'revoked') {
          discord.mode = 'ok'
          honored = issued + 1
        }
        return Response.json(tokens(form.get('refresh_token')!.split('.')[0]))
      }
      return Response.json(tokens(form.get('code')!))
    }
    const [id, serial] = (request.headers.get('authorization') ?? '').replace('Bearer ', '').split('.')
    const person = discord.people.get(id)
    if (!person) return new Response(null, { status: 401 })
    if (url.pathname.endsWith('/users/@me/guilds')) {
      discord.guildReads++
      if (discord.mode === 'limited') return new Response(null, { status: 429, headers: { 'retry-after': '1' } })
      if (discord.mode !== 'ok' || Number(serial) < honored) return new Response(null, { status: 401 })
      return Response.json(person.guilds.map((guild) => ({ id: guild, name: 'Server' })))
    }
    const { guilds: _, ...profile } = person
    return Response.json({ ...profile, global_name: person.username, avatar: person.avatar ?? null, discriminator: '0' })
  }) as typeof fetch
}
