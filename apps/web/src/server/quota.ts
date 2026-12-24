import { chatMode } from './provider'
import { identity } from './identity'
import { enabled } from './auth'
import type { DiscordStanding, Usage } from '../contracts'
import { discordLimit, guestLimit, limit } from '../limits'
import { admit } from './guards'
import { db } from './db'

export async function visitor(request: Request, headers: Headers) {
  return (await identity(request, headers)).id
}

export function allowance(member: boolean, discord?: DiscordStanding, accounts = enabled) {
  if (accounts && !member) return guestLimit
  return member && discord === 'verified' ? discordLimit : limit
}

// Everyone behind one address shares 125 messages. Verified Discord members share a separate 500, so
// a member is not stopped by the people around them and cannot use up those people's messages.
export function networkPool(network: string, cap: number) {
  return cap > limit
    ? { key: 'discord:' + network, max: discordLimit * 2.5 }
    : { key: network, max: limit * 2.5 }
}

// Storage everyone behind one address can fill in a UTC day, counted in steps of 5 MB: about 1 GB, or
// 200 small files. It uses the message counters' table under its own key.
const uploadStep = 5_000_000
const uploadSteps = 200
export async function takeUpload(network: string, size: number, now = new Date()) {
  const day = now.toISOString().slice(0, 10)
  const steps = Math.ceil(size / uploadStep)
  const [row] = await db()`
    insert into network_usage as n (fingerprint, day, used) values (${'upload:' + network},${day},${steps})
    on conflict (fingerprint) do update set day=excluded.day,
      used=case when n.day < excluded.day then excluded.used else n.used + excluded.used end
    where n.day < excluded.day or (n.day = excluded.day and n.used + excluded.used <= ${uploadSteps})
    returning used`
  return !!row
}
const exhausted = new Error('Limit reached')

export async function usage(
  id: string,
  network: string,
  take = false,
  now = new Date(),
  reservation?: string,
  cap = limit,
  member?: string,
): Promise<{ allowed: boolean; usage: Usage }> {
  const sql = db()
  const day = now.toISOString().slice(0, 10)
  const pool = networkPool(network, cap)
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
          insert into network_usage as n (fingerprint, day, used) values (${pool.key},${day},1)
          on conflict (fingerprint) do update set day=excluded.day,
            used=case when n.day < excluded.day then 1 else n.used + 1 end
          where n.day < excluded.day or (n.day = excluded.day and n.used < ${pool.max})
          returning used`
        if (!shared) throw exhausted // Roll back the individual charge too.
        if (member) {
          const [identity] = await tx`
            insert into network_usage as n (fingerprint, day, used) values (${member},${day},1)
            on conflict (fingerprint) do update set day=excluded.day,
              used=case when n.day < excluded.day then 1 else n.used + 1 end
            where n.day < excluded.day or (n.day = excluded.day and n.used < ${discordLimit})
            returning used`
          if (!identity) throw exhausted
          person.used = Math.max(person.used, identity.used)
        }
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
      select greatest(
          coalesce((select used from daily_usage where visitor=${id} and day=${day}),0),
          coalesce((select used from network_usage where fingerprint=${member ?? null} and day=${day}),0)) as used,
        coalesce((select used from network_usage where fingerprint=${pool.key} and day=${day}),0) as shared`
    used = row.used
    networkBlocked = used < cap && row.shared >= pool.max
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
