import { fileProblems, fileUrl, headBytes, isVideo, kindOf, maxBytes, mediaTypeOf, sniff } from './attachments'
import type { Attachment, MediaType, StoredFile } from './attachments'

// Gemini reads a picture in tiles and gains nothing past this.
const MAX_EDGE = 3072
const MAX_SOURCE = 40_000_000

const problem = (kind: keyof typeof fileProblems) => Error(fileProblems[kind])

// Always drawn again, even when it is small, which also drops where and when a photo was taken. It keeps
// its type where the browser can write it. A BMP, or a WebP in Safari, comes back as a PNG. A picture
// still over the limit becomes a JPEG and then a smaller one.
async function redraw(file: File, type: MediaType): Promise<Blob> {
  if (file.size > MAX_SOURCE) throw problem('image')
  const bitmap = await createImageBitmap(file).catch(() => {
    throw problem('read')
  })
  try {
    for (const [edge, quality, as] of [[MAX_EDGE, 0.92, type === 'image/bmp' ? 'image/png' : type], [MAX_EDGE, 0.86, 'image/jpeg'], [2048, 0.8, 'image/jpeg']] as const) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const context = canvas.getContext('2d')
      if (!context) throw problem('read')
      if (as === 'image/jpeg') {
        // A JPEG has no transparency. Without this it would turn black.
        context.fillStyle = '#fff'
        context.fillRect(0, 0, canvas.width, canvas.height)
      }
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, as, quality))
      if (blob && blob.size <= maxBytes.image) return blob
    }
  } finally {
    bitmap.close()
  }
  throw problem('image')
}

// Checks one chosen file and gets it ready to send. Throws a sentence that can be shown as it is.
export async function prepare(file: File): Promise<{ mediaType: MediaType; body: Blob }> {
  const mediaType = mediaTypeOf(file)
  if (!mediaType) throw problem(isVideo(file) ? 'video' : 'type')
  const kind = kindOf(mediaType)
  if (!file.size) throw problem('empty')
  if (kind !== 'image' && file.size > maxBytes[kind]) throw problem(kind)
  const bytes = await (kind === 'text' ? file : file.slice(0, headBytes)).arrayBuffer().catch(() => {
    throw problem('read')
  })
  const found = sniff(mediaType, new Uint8Array(bytes))
  if (found !== 'match') throw problem(found === 'video' ? 'video' : 'read')
  if (kind !== 'image') return { mediaType, body: file }
  const body = await redraw(file, mediaType)
  return { mediaType: body.type as MediaType, body }
}

type Approved = { path: string; mediaType: MediaType; size: number; expires: number; receipt: string }

// Sends a prepared file straight to storage. Our server approves it and never sees the bytes.
export async function store(name: string, { mediaType, body }: { mediaType: MediaType; body: Blob }, signal: AbortSignal, onProgress: (share: number) => void): Promise<StoredFile> {
  const asked = await fetch('/api/files', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, mediaType, size: body.size }),
    signal,
  })
  const answer = (await asked.json().catch(() => null)) as (Approved & { error?: string }) | null
  if (!asked.ok || !answer) throw Error(answer?.error ?? fileProblems.upload)
  const { path, ...receipt } = answer
  // Most visits never attach anything, so the storage client loads with the first file.
  const { upload } = await import('@vercel/blob/client')
  await upload(path, body, {
    access: 'private',
    handleUploadUrl: '/api/files/upload',
    clientPayload: JSON.stringify(receipt),
    contentType: mediaType,
    abortSignal: signal,
    onUploadProgress: ({ percentage }) => onProgress(percentage / 100),
  }).catch(() => {
    signal.throwIfAborted()
    // The storage client's own words are for developers.
    throw problem('upload')
  })
  return { name: name.slice(-100), mediaType, size: body.size, path }
}

// Takes back a file that was uploaded and not sent. Best effort: nothing on screen waits for it.
export const discard = ({ path }: Attachment) => void (path && fetch(fileUrl(path), { method: 'DELETE', keepalive: true }).catch(() => {}))
