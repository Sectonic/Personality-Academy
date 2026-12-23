import type { TransactionSql } from 'postgres'
import { z } from 'zod'
import { parseType } from '../codec'
import type { ParsedType, SavedType, SavedTypes, TypeStatus } from '../contracts'
import { codeOf, keepsEarlier } from '../ops'
import { enabled } from './auth'
import { db } from './db'
import type { Identity } from './identity'
import { logServerError } from './log'

// A code is accepted in any spelling parseType reads, with an optional #1-4 Social Type.
export const savedTypeEdit = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('save'),
    code: z.string().max(40).transform((code, ctx) => {
      const type = parseType(code)
      if (type) return type
      ctx.addIssue({ code: 'custom', message: 'Unknown OPS type' })
      return z.NEVER
    }),
  }).strict(),
  z.object({ action: z.literal('use'), use: z.boolean() }).strict(),
  z.object({ action: z.literal('clear') }).strict(),
])
export type SavedTypeEdit = z.input<typeof savedTypeEdit>

// What the assistant may do. Turning “My type” on or off is left to the person.
export type AgentTypeEdit = Exclude<z.output<typeof savedTypeEdit>, { action: 'use' }>

type Row = { code: string | null; social: ParsedType['social']; use: boolean | null; kept: { code: string; social: ParsedType['social']; use: boolean } | null }
type Sql = ReturnType<typeof db> | TransactionSql

function restore(code: string | null | undefined, social: ParsedType['social'], use: boolean): SavedType | null {
  const type = code ? parseType(code) : null
  return type && { type: { ...type, social }, use }
}

async function read(sql: Sql, visitor: string, thread?: string): Promise<SavedTypes> {
  const [row] = await sql<Row[]>`select u.saved_type as code,u.social,u.use_saved_type as use,t.type_context as kept
    from (select ${visitor}::uuid as visitor) v
    left join user_type u on u.visitor=v.visitor
    left join chat_thread t on t.visitor=v.visitor and t.id=${thread ?? null}::uuid`
  const saved = restore(row.code, row.social, !!row.use)
  // “My type” is one choice for the account, for as long as the account has a type to hold it.
  return { saved, kept: row.kept && restore(row.kept.code, row.kept.social, saved ? saved.use : row.kept.use) }
}

// A chat keeps the first saved type it meets.
const keep = (sql: Sql, visitor: string, thread: string) =>
  sql`update chat_thread t set type_context=jsonb_build_object('code',u.saved_type,'social',u.social,'use',u.use_saved_type)
    from user_type u where u.visitor=${visitor} and t.visitor=u.visitor and t.id=${thread} and t.type_context is null`

export const readSavedType = (visitor: string, thread?: string) => read(db(), visitor, thread)

// `thread` is the chat the change is made from.
export async function editSavedType(visitor: string, change: z.output<typeof savedTypeEdit>, thread?: string): Promise<SavedTypes> {
  return db().begin(async (sql) => {
    // Before the change, so that chat keeps what it had. After it, so a first type counts there at once.
    if (thread) await keep(sql, visitor, thread)
    switch (change.action) {
      case 'save':
        // Correcting a saved type keeps the choice of whether chat uses it, and so does removing one and
        // saving another from the same chat.
        await sql`insert into user_type(visitor,saved_type,social,use_saved_type) values (${visitor},${codeOf(change.code)},${change.code.social},
          coalesce((select (type_context->>'use')::boolean from chat_thread where visitor=${visitor} and id=${thread ?? null}::uuid),true))
          on conflict(visitor) do update set saved_type=excluded.saved_type,social=excluded.social`
        break
      case 'use': {
        const { count } = await sql`update user_type set use_saved_type=${change.use} where visitor=${visitor}`
        if (!count) await holdUse(sql, visitor, change.use)
        break
      }
      case 'clear': {
        const [removed] = await sql`delete from user_type where visitor=${visitor} returning use_saved_type as use`
        if (removed) await holdUse(sql, visitor, removed.use)
      }
    }
    if (thread) await keep(sql, visitor, thread)
    return read(sql, visitor, thread)
  })
}

// With no saved type left, the chats that keep an earlier one hold the “My type” choice.
const holdUse = (sql: Sql, visitor: string, use: boolean) =>
  sql`update chat_thread set type_context=jsonb_set(type_context,'{use}',to_jsonb(${use}::boolean)) where visitor=${visitor} and type_context is not null`

// What a reply in this chat may know about the user's own type. From here on the chat keeps that type.
// A failed lookup costs the reply that, never the reply itself.
export async function typeForChat({ id, email }: Pick<Identity, 'id' | 'email'>, thread: string): Promise<TypeStatus | undefined> {
  if (!email) return enabled ? { status: 'guest' } : undefined
  try {
    await keep(db(), id, thread)
    const types = await readSavedType(id, thread)
    const { saved, kept } = types
    if (!kept) return { status: 'unsaved' }
    const since = keepsEarlier(types) ? { since: saved ? ('changed' as const) : ('removed' as const) } : {}
    return kept.use ? { status: 'on', type: kept.type, ...since } : { status: 'off', ...since }
  } catch (error) {
    logServerError('[chat] saved type unavailable', error, { route: '/api/chat' })
  }
}
