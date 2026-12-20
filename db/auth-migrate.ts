import { getMigrations } from 'better-auth/db/migration'
import { createAuth } from '../src/server/auth'
import { db } from '../src/server/db'

const migration = await getMigrations(createAuth().options, { throwOnUnsafe: true })
await migration.runMigrations()
const sql = db()
await sql`create table if not exists pa_owner (
  user_id text primary key references pa_user(id), owner uuid unique not null default gen_random_uuid()
)`
await sql`create table if not exists pa_claimed (guest uuid primary key)`
await sql.end()
