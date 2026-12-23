import { fileProblems, isImage, matchesType, maxImageBytes, maxTextBytes, mediaTypeOf } from './attachments'
import type { FileProblem, LoadedAttachment } from './attachments'

const MAX_EDGE = 1600
const MAX_SOURCE = 40_000_000

const problem = (kind: FileProblem) => Error(fileProblems[kind])

function toBase64(bytes: Uint8Array) {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

// Always drawn again as a JPEG, even when it is small, which also drops where and when a photo was taken.
async function shrink(file: File): Promise<Uint8Array> {
  if (file.size > MAX_SOURCE) throw problem('image')
  const bitmap = await createImageBitmap(file).catch(() => {
    throw problem('read')
  })
  try {
    for (const [edge, quality] of [[MAX_EDGE, 0.86], [MAX_EDGE, 0.7], [1200, 0.65], [800, 0.6]]) {
      const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(bitmap.width * scale))
      canvas.height = Math.max(1, Math.round(bitmap.height * scale))
      const context = canvas.getContext('2d')
      if (!context) throw problem('read')
      // A JPEG has no transparency. Without this it would turn black.
      context.fillStyle = '#fff'
      context.fillRect(0, 0, canvas.width, canvas.height)
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality))
      if (blob && blob.size <= maxImageBytes) return new Uint8Array(await blob.arrayBuffer())
    }
  } finally {
    bitmap.close()
  }
  throw problem('image')
}

// Reads one chosen file into something that can be sent. Throws a sentence that can be shown as it is.
export async function loadFile(file: File): Promise<LoadedAttachment> {
  const mediaType = mediaTypeOf(file)
  if (!mediaType) throw problem('type')
  const name = file.name.slice(-100)
  if (isImage(mediaType)) return { name, mediaType: 'image/jpeg', data: toBase64(await shrink(file)) }
  if (file.size > maxTextBytes) throw problem('text')
  const bytes = new Uint8Array(await file.arrayBuffer())
  if (!bytes.length || !matchesType(mediaType, bytes)) throw problem('read')
  return { name, mediaType, data: toBase64(bytes) }
}
