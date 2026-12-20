import { configured, useGemini } from './provider'
import { randomUUID } from 'node:crypto'
import type { Usage } from '../contracts'
import { admit } from './guards'
import { db } from './db'

export const limit = 30
export function visitor(request: Request, headers: Headers) {
  headers.set('Cache-Control', 'private, no-store')
  const cookie = request.headers.get('cookie')?.match(/(?:^|;\s*)pa_visitor=([a-f0-9-]+)(?:;|$)/)?.[1]
  if (cookie && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(cookie)) return cookie
  const id = randomUUID()
  headers.set(
    'Set-Cookie',
    'pa_visitor=' +
      id +
      '; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax' +
      (new URL(request.url).protocol === 'https:' ? '; Secure' : ''),
  )
  return id
}

export const networkLimit = 75
const exhausted = new Error('Limit reached')

export async function usage(
  id: string,
  network: string,
  take = false,
  now = new Date(),
  reservation?: string,
): Promise<{ allowed: boolean; usage: Usage }> {
  const sql = db()
  const day = now.toISOString().slice(0, 10)
  let allowed = true
  let used = 0
  if (take) {
    try {
      used = await sql.begin(async (tx) => {
        const [person] = await tx`
          insert into daily_usage as u (visitor, day, used) values (${id},${day},1)
          on conflict (visitor) do update set day=excluded.day,
            used=case when u.day < excluded.day then 1 else u.used + 1 end
          where u.day < excluded.day or (u.day = excluded.day and u.used < ${limit})
          returning used`
        if (!person) throw exhausted
        const [shared] = await tx`
          insert into network_usage as n (fingerprint, day, used) values (${network},${day},1)
          on conflict (fingerprint) do update set day=excluded.day,
            used=case when n.day < excluded.day then 1 else n.used + 1 end
          where n.day < excluded.day or (n.day = excluded.day and n.used < ${networkLimit})
          returning used`
        if (!shared) throw exhausted // Roll back the individual charge too.
        if (reservation) await admit(tx, reservation, id, network, day)
        return person.used
      })
    } catch (error) {
      if (error !== exhausted) throw error
      allowed = false
    }
  }
  let networkBlocked = false
  if (!take || !allowed) {
    const [row] = await sql`
      select coalesce((select used from daily_usage where visitor=${id} and day=${day}),0) as used,
        coalesce((select used from network_usage where fingerprint=${network} and day=${day}),0) as shared`
    used = row.used
    networkBlocked = used < limit && row.shared >= networkLimit
  }
  return {
    allowed,
    usage: {
      used,
      limit,
      networkBlocked,
      resetAt: new Date(Date.parse(day) + 86400000).toISOString(),
      mode: configured() ? (useGemini() ? 'gemini' : 'inkling') : 'local',
    },
  }
}
