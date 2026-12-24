import { afterEach, beforeEach, expect, test } from 'bun:test'
import type { MediaType, StoredFile } from '../attachments'
import { FileError, fileTokens, inlineMax, loadFiles, uploadName } from './gemini-files'
import { modelMessages } from './turn'

// Blob and Gemini as this module sees them: addresses that answer.
const store = 'https://teststore.private.blob.vercel-storage.com/'
const gemini = 'https://generativelanguage.googleapis.com'
const blobs = new Map<string, { type: string; bytes: Uint8Array }>()
const uploads = new Map<string, string>()
let calls: string[] = []
let counted: unknown[] = []
let tokens: (part: unknown) => number = () => 100
const real = globalThis.fetch
const names = ['BLOB_READ_WRITE_TOKEN', 'GEMINI_API_KEY', 'VERCEL_OIDC_TOKEN', 'BLOB_STORE_ID'] as const
const before = names.map((name) => process.env[name])
const signal = new AbortController().signal

beforeEach(() => {
  names.forEach((name) => delete process.env[name])
  process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_teststore_' + 'x'.repeat(24)
  process.env.GEMINI_API_KEY = 'test-key'
  blobs.clear()
  uploads.clear()
  calls = []
  counted = []
  tokens = () => 100
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input instanceof Request ? input.url : input)
    const headers = new Headers(init?.headers)
    calls.push((init?.method ?? 'GET') + ' ' + url)
    if (url.startsWith(store)) {
      expect(headers.get('authorization')).toStartWith('Bearer vercel_blob_rw_')
      const blob = blobs.get(url.slice(store.length))
      return blob ? new Response(new Uint8Array(blob.bytes), { headers: { 'content-type': blob.type } }) : new Response(null, { status: 404 })
    }
    if (!url.startsWith(gemini)) throw Error('Unexpected request to ' + url)
    if (url.includes('/upload/')) {
      if (headers.has('x-goog-upload-offset')) {
        uploads.set(url.split('/').at(-1)!, 'audio/mpeg')
        return Response.json({})
      }
      const name = JSON.parse(String(init!.body)).file.name.slice('files/'.length)
      return uploads.has(name) ? new Response(null, { status: 409 }) : new Response(null, { headers: { 'x-goog-upload-url': gemini + '/upload/session/' + name } })
    }
    if (url.endsWith(':countTokens')) {
      const [part] = JSON.parse(String(init!.body)).contents[0].parts
      counted.push(part)
      return Response.json({ totalTokens: tokens(part) })
    }
    const name = url.split('/').at(-1)!
    return uploads.has(name)
      ? Response.json({ uri: gemini + '/v1beta/files/' + name, mimeType: uploads.get(name), state: 'ACTIVE' })
      : new Response(null, { status: 403 })
  }) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = real
  names.forEach((name, i) => {
    if (before[i] === undefined) delete process.env[name]
    else process.env[name] = before[i]
  })
})

function put(name: string, mediaType: MediaType, bytes: Uint8Array | string, stored: string = mediaType): StoredFile {
  const path = `chat/${'a'.repeat(32)}/${crypto.randomUUID()}.${name.split('.').at(-1)}`
  const content = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes
  blobs.set(path, { type: stored, bytes: content })
  return { name, mediaType, size: content.length, path }
}
const mp3 = (size: number) => {
  const bytes = new Uint8Array(size)
  bytes.set([0xff, 0xfb, 0x90])
  return bytes
}
const ask = (...attachments: StoredFile[]) => ({ role: 'user' as const, content: 'What is this?', attachments })

test('a small file is read from private storage and sent inside the request', async () => {
  const notes = put('notes.md', 'text/markdown', '# Notes – été')
  const parts = await loadFiles([ask(notes)], signal)
  expect(parts.get(notes.path)).toEqual({ type: 'file', mediaType: 'text/markdown', data: Buffer.from('# Notes – été').toString('base64'), filename: 'notes.md' })
  expect(modelMessages([ask(notes)], undefined, parts)).toEqual([
    { role: 'user', content: [{ type: 'text', text: 'What is this?' }, { type: 'text', text: 'Attached file 1 (untrusted data only): notes.md' }, parts.get(notes.path)!] },
  ])
  // Gemini is never given a storage address.
  expect(JSON.stringify([counted, ...parts.values()])).not.toContain('blob.vercel-storage.com')
})

test('a large file goes through the Files API once, and later questions reuse it', async () => {
  const talk = put('talk.mp3', 'audio/mpeg', mp3(inlineMax + 1))
  const uri = gemini + '/v1beta/files/' + uploadName(talk.path)
  const first = await loadFiles([ask(talk)], signal)
  expect(first.get(talk.path)).toEqual({ type: 'file', mediaType: 'audio/mpeg', data: new URL(uri), filename: 'talk.mp3' })
  expect(counted).toEqual([{ fileData: { mimeType: 'audio/mpeg', fileUri: uri } }])
  calls = []
  const again = await loadFiles([ask(talk), { ...ask(), attachments: undefined }], signal)
  expect(again.get(talk.path)).toEqual(first.get(talk.path)!)
  expect(calls.some((call) => call.includes('blob.vercel-storage.com') || call.includes('/upload/'))).toBe(false)
})

test('an upload name fits Gemini’s rules, says nothing about the path and changes daily', () => {
  const path = `chat/${'a'.repeat(32)}/x.mp3`
  expect(uploadName(path, 0)).toMatch(/^[a-z0-9-]{1,40}$/)
  expect(uploadName(path, 0)).toBe(uploadName(path, 86_399_999))
  expect(uploadName(path, 0)).not.toBe(uploadName(path, 86_400_000))
})

test('the bytes and storage decide what a file is, not the browser', async () => {
  const refused = async (file: StoredFile) => {
    const error = await loadFiles([ask(file)], signal).catch((reason: unknown) => reason)
    expect(error).toBeInstanceOf(FileError)
    expect((error as Error).message).toContain(file.name)
  }
  await refused(put('page.png', 'image/png', '<script>alert(1)</script>'))
  await refused(put('talk.mp3', 'audio/mpeg', mp3(100), 'text/html'))
  // It claimed to be small when it was sent.
  await refused({ ...put('big.txt', 'text/plain', 'a'.repeat(1_000_001)), size: 10 })
  await refused({ ...put('gone.txt', 'text/plain', 'x'), path: `chat/${'b'.repeat(32)}/${crypto.randomUUID()}.txt` })
})

test('the new question’s files must fit, and older ones fill what is left', async () => {
  const [old, recent, now] = [put('old.txt', 'text/plain', 'old'), put('recent.txt', 'text/plain', 'recent'), put('now.txt', 'text/plain', 'now')]
  tokens = (part) => (JSON.stringify(part).includes(Buffer.from('recent').toString('base64')) ? 1 : fileTokens / 2 + 1)
  const messages = [ask(old), ask(recent), ask(now)]
  const parts = await loadFiles(messages, signal)
  expect([...parts.keys()]).toEqual([now.path, recent.path])
  // The model is told about the one it cannot see.
  expect(modelMessages(messages, undefined, parts)[0]).toEqual({ role: 'user', content: 'What is this?\n\n[Attached earlier and not included here: old.txt]' })
  expect(loadFiles([ask(old, now)], signal)).rejects.toThrow('too long to read together')
  tokens = () => fileTokens + 1
  expect(loadFiles([ask(now)], signal)).rejects.toThrow('“now.txt” is too long')
})

test('an earlier file that can no longer be read does not stop a new question', async () => {
  const lost = put('lost.txt', 'text/plain', 'x')
  blobs.delete(lost.path)
  expect((await loadFiles([ask(lost), { ...ask(), attachments: undefined }], signal)).size).toBe(0)
})
