import { chatMode } from './provider'
import { identity } from './identity'
import { enabled } from './auth'
import type { Usage } from '../contracts'
import { admit } from './guards'
import { db } from './db'

export const limit = 50
export async function visitor(request: Request, headers: Headers) {
  return (await identity(request, headers)).id
}

export function allowance(member: boolean) {
  return enabled && !member ? 20 : limit
}

export const networkLimit = limit * 2.5
const exhausted = new Error('Limit reached')

export async function usage(
  id: string,
  network: string,
  take = false,
  now = new Date(),
  reservation?: string,
  cap = limit,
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
          where u.day < excluded.day or (u.day = excluded.day and u.used < ${cap})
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
    networkBlocked = used < cap && row.shared >= networkLimit
  }
  return {
    allowed,
    usage: {
      used,
      limit: cap,
      networkBlocked,
      resetAt: new Date(Date.parse(day) + 86400000).toISOString(),
      mode: chatMode(),
    },
  }
}
