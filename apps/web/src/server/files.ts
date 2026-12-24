import { randomUUID } from 'node:crypto'
import { del, get } from '@vercel/blob'
import { handleUpload, type HandleUploadBody } from '@vercel/blob/client'
import { z } from 'zod'
import { endingOf, filePath, kindOf, maxBytes, mediaTypes } from '../attachments'
import { db } from './db'
import { logServerError } from './log'
import { fileOwner, uploadReceipt, validReceipt } from './network'

// Attachments are private. They sit in a private Blob store, and only `/api/files` reads them out.
export const filesReady = () => !!process.env.BLOB_READ_WRITE_TOKEN?.trim()

// Long enough for 25 MB on a slow phone.
const uploadTime = 15 * 60_000

export const uploadRequest = z
  .object({ name: z.string().trim().min(1).max(255), mediaType: z.enum(mediaTypes), size: z.number().int().positive() })
  .strict()
  .refine(({ mediaType, size }) => size <= maxBytes[kindOf(mediaType)])

// Approves one file and picks where it goes, so a browser never names its own path.
export function approveUpload(visitor: string, { name, mediaType, size }: z.infer<typeof uploadRequest>) {
  const path = `chat/${fileOwner(visitor)}/${randomUUID()}.${endingOf(name, mediaType)}`
  const upload = { path, mediaType, size, expires: Date.now() + uploadTime }
  return { ...upload, receipt: uploadReceipt(upload) }
}

const payload = z.object({ mediaType: z.enum(mediaTypes), size: z.number().int().positive(), expires: z.number().int(), receipt: z.string() })

// Hands the browser a token for exactly the upload that was approved: that path, type and size, once.
// Null when it was not approved, or was for someone else.
export async function uploadToken(request: Request, visitor: string, value: unknown) {
  const event = z
    .object({ type: z.literal('blob.generate-client-token'), payload: z.object({ pathname: z.string().regex(filePath), clientPayload: z.string().max(1000), multipart: z.boolean() }) })
    .safeParse(value)
  if (!event.success) return null
  const { pathname, clientPayload } = event.data.payload
  let claimed: unknown
  try {
    claimed = JSON.parse(clientPayload)
  } catch {
    return null
  }
  const approved = payload.safeParse(claimed)
  if (!approved.success || !belongsTo(visitor, pathname)) return null
  const { receipt, ...upload } = approved.data
  if (!validReceipt({ path: pathname, ...upload }, receipt)) return null
  return handleUpload({
    request,
    body: event.data satisfies HandleUploadBody,
    onBeforeGenerateToken: async () => ({
      allowedContentTypes: [upload.mediaType],
      maximumSizeInBytes: upload.size,
      validUntil: upload.expires,
      addRandomSuffix: false,
      allowOverwrite: false,
    }),
  })
}

const belongsTo = (visitor: string, path: string) => path.startsWith(`chat/${fileOwner(visitor)}/`)

// Whether a visitor may use every one of these files: ones they uploaded, or ones already in their chats.
// The second covers chats that moved to an account when a guest signed in.
export async function ownsFiles(visitor: string, paths: readonly string[]) {
  const others = [...new Set(paths)].filter((path) => !belongsTo(visitor, path))
  if (!others.length) return true
  const sql = db()
  const [row] = await sql`select count(distinct f->>'path')::int as found from chat_turn m
    cross join lateral jsonb_array_elements(m.details->'attachments') f
    where m.visitor=${visitor} and f->>'path' = any(${others})`
  return row.found === others.length
}

const holding = (path: string) => db().json([{ attachments: [{ path }] }])
export async function sharesFile(share: string, path: string) {
  const [row] = await db()`select 1 from chat_share where id=${share} and turns @> ${holding(path)}`
  return !!row
}

export const readFile = (path: string, { range, signal }: { range?: string | null; signal?: AbortSignal } = {}) =>
  get(path, { access: 'private', abortSignal: signal, ...(range && { headers: { range } }) })

// Drops a file that was taken back before it was sent. One that a chat already holds stays.
export async function discardFile(visitor: string, path: string) {
  if (!belongsTo(visitor, path)) return
  const [used] = await db()`select 1 from chat_turn where visitor=${visitor} and details @> ${db().json({ attachments: [{ path }] })} limit 1`
  if (!used) await deleteFiles([path])
}

// Runs after the chat is gone, so a storage error is logged and never brings the chat back.
export async function deleteFiles(paths: readonly string[]) {
  if (!paths.length || !filesReady()) return
  await del([...paths]).catch((error) => logServerError('[files] delete failed', error, { files: paths.length }))
}
