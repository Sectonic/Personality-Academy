// Files sent with a question. The same rules run in the browser, to explain a problem before sending,
// and on the server, which trusts none of it.
export const imageTypes = ['image/png', 'image/jpeg', 'image/webp'] as const
export const textTypes = ['text/plain', 'text/markdown', 'text/csv'] as const
export const mediaTypes = [...imageTypes, ...textTypes] as const
export type MediaType = (typeof mediaTypes)[number]

// `data` is base64. It lives only in the page that attached the file, so a chat read back has none.
export type Attachment = { name: string; mediaType: MediaType; data?: string }
export type LoadedAttachment = Attachment & { data: string }

export const maxFiles = 4
export const maxImageBytes = 600_000
export const maxTextBytes = 100_000
// Base64 adds a third. The largest legal request stays under this, and this under Vercel's 4.5 MB.
export const maxChatBody = 4_000_000

export const isImage = (type: MediaType) => (imageTypes as readonly string[]).includes(type)
export const isLoaded = (file: Attachment): file is LoadedAttachment => !!file.data
export const maxBytes = (type: MediaType) => (isImage(type) ? maxImageBytes : maxTextBytes)
export const byteLength = (base64: string) => (base64.length / 4) * 3 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0)

// Browsers often leave the type of a text file blank or guess it from the desktop's own settings, so go by its name.
const textExtensions: Record<string, MediaType> = {
  txt: 'text/plain', log: 'text/plain', json: 'text/plain', srt: 'text/plain', vtt: 'text/plain', tsv: 'text/plain',
  md: 'text/markdown', markdown: 'text/markdown', csv: 'text/csv',
}
export const accept = [...imageTypes, ...Object.keys(textExtensions).map((extension) => '.' + extension)].join(',')
export function mediaTypeOf(file: { name: string; type: string }): MediaType | undefined {
  return imageTypes.find((type) => type === file.type) ?? textExtensions[file.name.split('.').at(-1)!.toLowerCase()]
}

const startsWith = (bytes: Uint8Array, signature: readonly number[], at = 0) => signature.every((byte, i) => bytes[at + i] === byte)
const signatures: Record<(typeof imageTypes)[number], (bytes: Uint8Array) => boolean> = {
  'image/png': (bytes) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  'image/jpeg': (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  'image/webp': (bytes) => startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8),
}

// Whether the bytes are what the type says. A declared type alone proves nothing.
export function matchesType(type: MediaType, bytes: Uint8Array) {
  if (type in signatures) return signatures[type as keyof typeof signatures](bytes)
  if (bytes.includes(0)) return false
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes)
    return true
  } catch {
    return false
  }
}

export const fileProblems = {
  type: 'Attach a PNG, JPEG or WebP image, or a text file such as .txt, .md, .csv or .json.',
  count: `You can attach up to ${maxFiles} files to one message.`,
  image: 'That image is too large to send, even after shrinking it.',
  text: `Text files can be up to ${maxTextBytes / 1000} KB each.`,
  read: 'That file couldn’t be read. Try another copy.',
} as const
export type FileProblem = keyof typeof fileProblems

// What the model is told about files it can no longer open, such as those sent before a reload.
export const missingFiles = (files: readonly Attachment[]) =>
  `\n\n[Attached earlier and no longer available: ${files.map((file) => file.name).join(', ')}]`
