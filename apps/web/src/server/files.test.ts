import { afterEach, beforeEach, expect, test } from 'bun:test'
import { getPayloadFromClientToken } from '@vercel/blob/client'
import { filePath } from '../attachments'
import { approveUpload, filesReady, uploadRequest, uploadToken } from './files'
import { contentSecurityPolicy } from './security'

const visitor = crypto.randomUUID()
const file = { name: 'Talk.mp3', mediaType: 'audio/mpeg' as const, size: 9_000_000 }
const request = new Request('https://example.test/api/files/upload', { method: 'POST' })
const names = ['BLOB_READ_WRITE_TOKEN', 'PA_NETWORK_SECRET'] as const
const before = names.map((name) => process.env[name])
const now = Date.now

beforeEach(() => {
  process.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_teststore_' + 'x'.repeat(24)
  process.env.PA_NETWORK_SECRET = 'test-only'
})
afterEach(() => {
  Date.now = now
  names.forEach((name, i) => {
    if (before[i] === undefined) delete process.env[name]
    else process.env[name] = before[i]
  })
})

const event = ({ path, ...claimed }: ReturnType<typeof approveUpload>) => ({
  type: 'blob.generate-client-token',
  payload: { pathname: path, multipart: false, clientPayload: JSON.stringify(claimed) },
})

test('only allowed types and sizes are approved', () => {
  expect(uploadRequest.safeParse(file).success).toBe(true)
  for (const wrong of [
    { ...file, mediaType: 'video/mp4' },
    { ...file, mediaType: 'image/svg+xml' },
    { ...file, size: 25_000_001 },
    { ...file, size: 0 },
    { name: 'a.txt', mediaType: 'text/plain', size: 1_000_001 },
    { name: 'a.png', mediaType: 'image/png', size: 10_000_001 },
    { ...file, path: 'chat/elsewhere' },
  ]) expect(uploadRequest.safeParse(wrong).success).toBe(false)
})

test('a path is random, keeps the ending, and never shows the visitor id that lets a guest in', () => {
  const [one, two] = [approveUpload(visitor, file), approveUpload(visitor, file)]
  expect(one.path).toMatch(filePath)
  expect(one.path).toEndWith('.mp3')
  expect(one.path).not.toBe(two.path)
  expect(one.path).not.toContain(visitor)
})

test('a token allows exactly the approved upload', async () => {
  const approved = approveUpload(visitor, file)
  const answer = await uploadToken(request, visitor, event(approved))
  if (!answer || !('clientToken' in answer)) throw Error('Expected a token')
  expect(getPayloadFromClientToken(answer.clientToken)).toMatchObject({
    pathname: approved.path,
    allowedContentTypes: ['audio/mpeg'],
    maximumSizeInBytes: file.size,
    addRandomSuffix: false,
    allowOverwrite: false,
    validUntil: approved.expires,
  })
  expect(answer.clientToken).not.toContain(process.env.BLOB_READ_WRITE_TOKEN!)
})

test('nothing else gets a token', async () => {
  const approved = approveUpload(visitor, file)
  const other = approveUpload(visitor, file)
  const refused = async (value: unknown, who = visitor) => expect(await uploadToken(request, who, value)).toBeNull()
  // Someone else's upload, then each approved fact changed on its own.
  await refused(event(approved), crypto.randomUUID())
  await refused(event({ ...approved, size: 24_000_000 }))
  await refused(event({ ...approved, mediaType: 'text/html' as never }))
  await refused(event({ ...approved, path: other.path }))
  await refused(event({ ...approved, path: 'chat/../secrets.txt' }))
  await refused(event({ ...approved, expires: approved.expires + 1 }))
  await refused(event({ ...approved, receipt: 'f'.repeat(64) }))
  await refused(event({ ...approved, receipt: 'é' }))
  await refused({ type: 'blob.upload-completed', payload: { blob: { pathname: approved.path }, tokenPayload: '' } })
  await refused({ ...event(approved), payload: { ...event(approved).payload, clientPayload: 'not json' } })
  await refused(null)
  Date.now = () => now() + 16 * 60_000
  await refused(event(approved))
})

test('without a storage token uploads are off', () => {
  expect(filesReady()).toBe(true)
  process.env.BLOB_READ_WRITE_TOKEN = ' '
  expect(filesReady()).toBe(false)
})

test('the page may upload to Blob and play its own recordings, and nothing wider', () => {
  const policy = contentSecurityPolicy('n', false)
  expect(policy).toContain("connect-src 'self' https://vercel.com/api/blob/;")
  expect(policy).toContain("media-src 'self' blob:;")
})
