import { z } from 'zod'
import { parseType } from '../codec'
import type { ParsedType, SavedType, TypeStatus } from '../contracts'
import { codeOf } from '../ops'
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

type Row = { saved_type: string; social: ParsedType['social']; use_saved_type: boolean }

export async function readSavedType(visitor: string): Promise<SavedType | null> {
  const [row] = await db()<Row[]>`select saved_type,social,use_saved_type from user_type where visitor=${visitor}`
  const type = row && parseType(row.saved_type)
  return type ? { type: { ...type, social: row.social }, use: row.use_saved_type } : null
}

export async function editSavedType(visitor: string, change: z.output<typeof savedTypeEdit>) {
  const sql = db()
  switch (change.action) {
    case 'save':
      // Correcting a saved type keeps the choice of whether chat uses it.
      await sql`insert into user_type(visitor,saved_type,social) values (${visitor},${codeOf(change.code)},${change.code.social})
        on conflict(visitor) do update set saved_type=excluded.saved_type,social=excluded.social`
      break
    case 'use':
      await sql`update user_type set use_saved_type=${change.use} where visitor=${visitor}`
      break
    case 'clear':
      await sql`delete from user_type where visitor=${visitor}`
  }
  return readSavedType(visitor)
}

// What a reply may know about the user's own type. A failed lookup costs it that, never the reply.
export async function typeForChat({ id, email }: Pick<Identity, 'id' | 'email'>): Promise<TypeStatus | undefined> {
  if (!email) return enabled ? { status: 'guest' } : undefined
  try {
    const saved = await readSavedType(id)
    return !saved ? { status: 'unsaved' } : saved.use ? { status: 'on', type: saved.type } : { status: 'off' }
  } catch (error) {
    logServerError('[chat] saved type unavailable', error, { route: '/api/chat' })
  }
}
