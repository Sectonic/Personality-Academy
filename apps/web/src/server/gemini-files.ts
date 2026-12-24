import { createHash } from 'node:crypto'
import type { FilePart } from 'ai'
import { z } from 'zod'
import { headBytes, kindOf, maxBytes, sniff } from '../attachments'
import type { StoredFile } from '../attachments'
import { readFile } from './files'
import { logServerError } from './log'
import { flashModel } from './provider'

// How a stored file reaches Gemini. Blob is private, so Gemini cannot fetch the file by its address. A
// signed one would work, but Gemini fetches at most 15 MB that way. The server reads the file instead
// and sends a small one inside the request. A larger one goes through Gemini's Files API, which keeps
// it for 48 hours, so the steps of a reply and the questions after it name it instead of sending it again.
export const inlineMax = 4_000_000

// All files in one request, in tokens. An hour of speech is about 115,000 and a page of a PDF about 560.
// Six steps at this size stay near what admission reserves for one reply.
export const fileTokens = 250_000

// Said to the person as it stands.
export class FileError extends Error {
  override name = 'FileError'
}

const api = 'https://generativelanguage.googleapis.com'
const call = (path: string, init: RequestInit = {}) =>
  fetch(api + path, { ...init, headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY ?? '', 'Content-Type': 'application/json', ...init.headers } })

// The same file gets the same name all day, so an upload can be found again with nothing stored here.
// The name changes daily and a copy lasts two days, so one is never about to expire while in use.
export const uploadName = (path: string, now = Date.now()) =>
  'pa-' + createHash('sha256').update(`${path}:${Math.floor(now / 86_400_000)}`).digest('hex').slice(0, 36)

const resource = z.object({ uri: z.url(), mimeType: z.string(), state: z.string() })

async function uploaded(name: string, signal: AbortSignal) {
  for (;;) {
    const response = await call('/v1beta/files/' + name, { signal })
    // Gemini answers 403, not 404, for a name it does not have.
    if (!response.ok) return null
    const file = resource.parse(await response.json())
    if (file.state === 'ACTIVE') return file
    if (file.state !== 'PROCESSING') throw Error('Gemini could not process a file')
    await new Promise((done) => setTimeout(done, 1000))
    signal.throwIfAborted()
  }
}

async function upload(name: string, mediaType: string, bytes: Uint8Array<ArrayBuffer>, signal: AbortSignal) {
  const start = await call('/upload/v1beta/files', {
    method: 'POST',
    headers: {
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(bytes.length),
      'X-Goog-Upload-Header-Content-Type': mediaType,
    },
    body: JSON.stringify({ file: { name: 'files/' + name } }),
    signal,
  })
  // 409 means another reply is uploading the same file, or already has.
  if (start.status !== 409) {
    const address = start.headers.get('x-goog-upload-url')
    if (!start.ok || !address) throw Error('Gemini refused a file upload')
    const sent = await fetch(address, { method: 'POST', headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' }, body: bytes, signal })
    if (!sent.ok) throw Error('Gemini file upload failed')
  }
  const file = await uploaded(name, signal)
  if (!file) throw Error('Gemini lost a file upload')
  return file
}

async function bounded(stream: ReadableStream<Uint8Array>, max: number) {
  const chunks: Uint8Array[] = []
  let length = 0
  for await (const chunk of stream as unknown as AsyncIterable<Uint8Array>) {
    length += chunk.length
    if (length > max) throw Error('Stored file is larger than its type allows')
    chunks.push(chunk)
  }
  return new Uint8Array(Buffer.concat(chunks))
}

// One stored file as a part of a Gemini request. The browser's word for its type and size only picks
// where to look first. What storage and the bytes say decides.
export async function toPart({ path, name, mediaType, size }: StoredFile, signal: AbortSignal): Promise<FilePart> {
  const part = (data: string | URL, type: string = mediaType): FilePart => ({ type: 'file', mediaType: type, data, filename: name })
  const copy = uploadName(path)
  if (size > inlineMax) {
    const file = await uploaded(copy, signal)
    if (file) return part(new URL(file.uri), file.mimeType)
  }
  const stored = await readFile(path, { signal })
  if (!stored?.stream) throw Error('Stored file is missing')
  if (stored.blob.contentType !== mediaType) throw Error('Stored file has another type')
  const bytes = await bounded(stored.stream, maxBytes[kindOf(mediaType)])
  if (sniff(mediaType, kindOf(mediaType) === 'text' ? bytes : bytes.subarray(0, headBytes)) !== 'match') throw Error('Stored file is not what its type says')
  if (bytes.length <= inlineMax) return part(Buffer.from(bytes).toString('base64'))
  const file = await upload(copy, mediaType, bytes, signal)
  return part(new URL(file.uri), file.mimeType)
}

async function countTokens({ mediaType, data }: FilePart, signal: AbortSignal) {
  // A picture costs about the same whatever its size.
  if (mediaType.startsWith('image/')) return 1_100
  const content = data instanceof URL ? { fileData: { mimeType: mediaType, fileUri: data.href } } : { inlineData: { mimeType: mediaType, data } }
  const response = await call(`/v1beta/models/${flashModel}:countTokens`, { method: 'POST', body: JSON.stringify({ contents: [{ role: 'user', parts: [content] }] }), signal })
  if (!response.ok) throw Error('Gemini could not count a file')
  return z.object({ totalTokens: z.number() }).parse(await response.json()).totalTokens
}

export type FileParts = ReadonlyMap<string, FilePart>
type Asked = readonly { attachments?: readonly StoredFile[] }[]

// Every file this request can carry, by path. The newest question's files must all come along, or the
// reply would be about something it never saw. Earlier ones fill what room is left, newest first.
export async function loadFiles(messages: Asked, signal: AbortSignal): Promise<FileParts> {
  const parts = new Map<string, FilePart>()
  const asked = new Set(messages.at(-1)?.attachments?.map((file) => file.path))
  const files = new Map([...messages].reverse().flatMap((message) => message.attachments ?? []).map((file) => [file.path, file]))
  const loaded = await Promise.all(
    [...files.values()].map(async (file) => {
      try {
        const part = await toPart(file, signal)
        return { file, part, tokens: await countTokens(part, signal) }
      } catch (error) {
        signal.throwIfAborted()
        logServerError('[files] load failed', error, { mediaType: file.mediaType, size: file.size })
        if (asked.has(file.path)) throw new FileError(`I couldn’t open “${file.name}”. Try attaching it again, or send a different copy.`)
        return null
      }
    }),
  )
  let room = fileTokens
  for (const item of loaded) {
    if (!item) continue
    const { file, part, tokens } = item
    if (tokens <= room) {
      parts.set(file.path, part)
      room -= tokens
    } else if (asked.has(file.path))
      throw new FileError(asked.size > 1 ? 'Those files are too long to read together. Send fewer at once, or shorter ones.' : `“${file.name}” is too long to read at once. Send a shorter part of it.`)
  }
  return parts
}
