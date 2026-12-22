import postgres from 'postgres'

let pool: ReturnType<typeof postgres> | undefined
export function db() {
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL on the server')
  return (pool ??= postgres(process.env.DATABASE_URL, { max: 6, idle_timeout: 20, connect_timeout: 30 }))
}
