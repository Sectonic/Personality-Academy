// Files sent with a question. The same rules run in the browser, to explain a problem before anything
// is uploaded, and on the server, which trusts none of it.
export type FileKind = 'image' | 'pdf' | 'audio' | 'text'

type Rule = {
  kind: FileKind
  extensions: readonly string[]
  // Other names browsers and desktops give the same type.
  aliases?: readonly string[]
}

const MB = 1_000_000
// Every type Gemini reads that a chat accepts. It takes no type for subtitles, so those go as plain text.
const rules = {
  'image/png': { kind: 'image', extensions: ['png'] },
  'image/jpeg': { kind: 'image', extensions: ['jpg', 'jpeg'], aliases: ['image/jpg'] },
  'image/webp': { kind: 'image', extensions: ['webp'] },
  'image/bmp': { kind: 'image', extensions: ['bmp'], aliases: ['image/x-ms-bmp'] },
  'application/pdf': { kind: 'pdf', extensions: ['pdf'] },
  'audio/mpeg': { kind: 'audio', extensions: ['mp3'], aliases: ['audio/mp3'] },
  'audio/mp4': { kind: 'audio', extensions: ['m4a'], aliases: ['audio/m4a', 'audio/x-m4a'] },
  'audio/wav': { kind: 'audio', extensions: ['wav'], aliases: ['audio/x-wav', 'audio/wave', 'audio/vnd.wave'] },
  'audio/aac': { kind: 'audio', extensions: ['aac'], aliases: ['audio/x-aac', 'audio/aacp'] },
  'audio/ogg': { kind: 'audio', extensions: ['ogg', 'oga'] },
  'audio/flac': { kind: 'audio', extensions: ['flac'], aliases: ['audio/x-flac'] },
  'audio/opus': { kind: 'audio', extensions: ['opus'] },
  'audio/webm': { kind: 'audio', extensions: ['webm', 'weba'] },
  'audio/aiff': { kind: 'audio', extensions: ['aiff', 'aif'], aliases: ['audio/x-aiff'] },
  'text/plain': { kind: 'text', extensions: ['txt', 'log', 'json', 'srt', 'vtt', 'tsv'], aliases: ['application/json', 'text/vtt', 'application/x-subrip', 'text/tab-separated-values'] },
  'text/markdown': { kind: 'text', extensions: ['md', 'markdown'] },
  'text/csv': { kind: 'text', extensions: ['csv'] },
  'text/html': { kind: 'text', extensions: ['html', 'htm'] },
  'text/xml': { kind: 'text', extensions: ['xml'], aliases: ['application/xml'] },
  'text/rtf': { kind: 'text', extensions: ['rtf'], aliases: ['application/rtf'] },
  'text/css': { kind: 'text', extensions: ['css'] },
  'text/javascript': { kind: 'text', extensions: ['js'], aliases: ['application/javascript'] },
} as const satisfies Record<string, Rule>

export type MediaType = keyof typeof rules
export const mediaTypes = Object.keys(rules) as [MediaType, ...MediaType[]]
const entries = Object.entries(rules) as [MediaType, Rule][]

// `path` is where the private copy lives. Turns saved before files were kept have only a name and a type.
// `preview` is an address this page can show it from: the file itself before a reload, or a shared copy.
export type Attachment = { name: string; mediaType: MediaType; size?: number; path?: string; preview?: string }
export type StoredFile = { name: string; mediaType: MediaType; size: number; path: string }

export const maxFiles = 4
// The question a message without words is stored and answered under. Its bubble is never drawn.
export const wordless = 'Take a look at this.'
// Files sent again with follow-ups, newest first. Older ones are only named.
export const maxSentFiles = 8
export const maxBytes: Record<FileKind, number> = { image: 10 * MB, pdf: 25 * MB, audio: 25 * MB, text: MB }
// Words and references to files, never the files. Well under Vercel's 4.5 MB.
export const maxChatBody = MB

export const kindOf = (type: MediaType): FileKind => rules[type].kind
export const isStored = (file: Attachment): file is Attachment & StoredFile => !!file.path && !!file.size
export const extensionOf = (name: string) => (name.includes('.') ? name.split('.').at(-1)!.toLowerCase() : '')
// The ending a stored copy gets: the file's own when it suits its type.
export const endingOf = (name: string, type: MediaType) => {
  const known: readonly string[] = rules[type].extensions
  return known.includes(extensionOf(name)) ? extensionOf(name) : known[0]
}
export const accept = entries.flatMap(([type, { extensions }]) => [type, ...extensions.map((extension) => '.' + extension)]).join(',')

// Browsers often leave the type of a file blank or guess it from the desktop's own settings, so its name
// goes first. A pasted file may have no useful name, and then its type decides.
export function mediaTypeOf(file: { name: string; type: string }): MediaType | undefined {
  const extension = extensionOf(file.name)
  const type = file.type.split(';')[0].toLowerCase()
  return (entries.find(([, rule]) => rule.extensions.includes(extension)) ?? entries.find(([name, rule]) => name === type || rule.aliases?.includes(type)))?.[0]
}

const videoExtensions = ['mp4', 'm4v', 'mov', 'mpeg', 'mpg', 'avi', '3gp', '3gpp', 'flv', 'wmv', 'mkv', 'ogv']
export const isVideo = (file: { name: string; type: string }) => file.type.startsWith('video/') || videoExtensions.includes(extensionOf(file.name))

// How much of a file `sniff` needs.
export const headBytes = 64 * 1024
const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to))
const holds = (bytes: Uint8Array, word: string) => {
  const codes = [...word].map((letter) => letter.charCodeAt(0))
  return bytes.some((_, at) => codes.every((code, i) => bytes[at + i] === code))
}
const tagged = (bytes: Uint8Array) => ascii(bytes, 0, 3) === 'ID3'
const sync = (bytes: Uint8Array, mask: number, value: number) => bytes[0] === 0xff && (bytes[1] & mask) === value

const signatures: Partial<Record<MediaType, (head: Uint8Array) => boolean>> = {
  'image/png': (head) => ascii(head, 0, 8) === '\x89PNG\r\n\x1a\n',
  'image/jpeg': (head) => ascii(head, 0, 3) === '\xff\xd8\xff',
  'image/webp': (head) => ascii(head, 0, 4) === 'RIFF' && ascii(head, 8, 12) === 'WEBP',
  'image/bmp': (head) => ascii(head, 0, 2) === 'BM',
  'application/pdf': (head) => ascii(head, 0, 1024).includes('%PDF-'),
  // An MPEG frame, with a layer. AAC uses the same first bits and leaves the layer empty.
  'audio/mpeg': (head) => tagged(head) || (sync(head, 0xe0, 0xe0) && (head[1] & 0x06) !== 0),
  'audio/aac': (head) => tagged(head) || sync(head, 0xf6, 0xf0) || ascii(head, 0, 4) === 'ADIF',
  'audio/mp4': (head) => ascii(head, 4, 8) === 'ftyp',
  'audio/wav': (head) => ['RIFF', 'RF64'].includes(ascii(head, 0, 4)) && ascii(head, 8, 12) === 'WAVE',
  'audio/ogg': (head) => ascii(head, 0, 4) === 'OggS',
  'audio/opus': (head) => ascii(head, 0, 4) === 'OggS',
  'audio/flac': (head) => tagged(head) || ascii(head, 0, 4) === 'fLaC',
  'audio/webm': (head) => ascii(head, 0, 4) === '\x1a\x45\xdf\xa3',
  'audio/aiff': (head) => ascii(head, 0, 4) === 'FORM' && ['AIFF', 'AIFC'].includes(ascii(head, 8, 12)),
}

// What the bytes say about a declared type, which alone proves nothing. WebM and Ogg hold pictures or
// sound under one signature, so the codecs they list near the start decide.
export function sniff(type: MediaType, bytes: Uint8Array): 'match' | 'video' | 'mismatch' {
  const head = bytes.subarray(0, headBytes)
  if (kindOf(type) === 'text') {
    if (bytes.includes(0)) return 'mismatch'
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(bytes)
      return 'match'
    } catch {
      return 'mismatch'
    }
  }
  if (!signatures[type]!(head)) return 'mismatch'
  if (type === 'audio/webm' && ['V_VP', 'V_AV1', 'V_MPEG'].some((codec) => holds(head, codec))) return 'video'
  if (type === 'audio/ogg' && holds(head, '\x80theora')) return 'video'
  return 'match'
}

const megabytes = (bytes: number) => bytes / MB + ' MB'
export const fileProblems = {
  type: 'Attach an image (PNG, JPEG, WebP or BMP), a PDF, an audio file, or a text file such as .txt, .md, .csv or .json.',
  video: 'Videos aren’t supported yet. Attach an image, a PDF, an audio file or a text file instead.',
  count: `You can attach up to ${maxFiles} files to one message.`,
  image: `That image is over ${megabytes(maxBytes.image)}, even after shrinking it.`,
  pdf: `PDFs can be up to ${megabytes(maxBytes.pdf)} each.`,
  audio: `Audio files can be up to ${megabytes(maxBytes.audio)} each.`,
  text: `Text files can be up to ${megabytes(maxBytes.text)} each.`,
  empty: 'That file is empty.',
  read: 'That file couldn’t be read. Try another copy.',
  upload: 'That file didn’t finish uploading. Try attaching it again.',
} as const

export function sizeLabel(bytes: number) {
  return bytes >= MB ? (bytes / MB).toFixed(1).replace('.0', '') + ' MB' : Math.max(1, Math.round(bytes / 1000)) + ' KB'
}
// “PDF”, “MP3”, “CSV”. What a chip says a file is.
export const typeLabel = (file: Attachment) => endingOf(file.name, file.mediaType).toUpperCase()

// `chat/<owner>/<file>`. The owner is a keyed digest, never the visitor's own id, which is their key to the chat.
export const filePath = /^chat\/[a-f0-9]{32}\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}\.[a-z0-9]{2,8}$/
// Where a stored file is shown from. The server checks who is asking, or that the shared chat includes it.
export const fileUrl = (path: string, share?: string) => '/api/files?' + new URLSearchParams({ path, ...(share && { share }) })

// What the model is told about files that did not come along.
export const missingFiles = (files: readonly Attachment[]) =>
  `\n\n[Attached earlier and not included here: ${files.map((file) => file.name).join(', ')}]`
