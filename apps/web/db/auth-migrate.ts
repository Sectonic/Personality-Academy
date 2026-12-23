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
// Better Auth looks for an existing login and then inserts one, so two callbacks at once could attach
// the same Google or Discord identity to two accounts.
await sql`create unique index if not exists pa_login_identity on pa_login("providerId","accountId")`
// The Discord user ID is the login's own accountId. Unlinking or deleting the account removes this row.
await sql`create table if not exists pa_discord (
  login_id text primary key references pa_login(id) on delete cascade,
  in_server boolean not null default false,
  name text,
  avatar text,
  checked_at timestamptz,
  failed_at timestamptz,
  tried_at timestamptz not null default now()
)`
await sql`alter table pa_discord enable row level security`
await sql.end()
