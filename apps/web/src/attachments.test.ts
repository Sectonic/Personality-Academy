import { expect, test } from 'bun:test'
import { accept, endingOf, fileProblems, isVideo, maxBytes, mediaTypeOf, mediaTypes, sizeLabel, sniff, typeLabel } from './attachments'
import type { MediaType } from './attachments'
import { advance } from './useAttachments'

const bytes = (text: string) => Uint8Array.from(text, (letter) => letter.charCodeAt(0))

test('every promised file is recognised by its name', () => {
  const types: Record<string, MediaType> = {
    'a.PNG': 'image/png', 'a.jpg': 'image/jpeg', 'a.jpeg': 'image/jpeg', 'a.webp': 'image/webp', 'a.bmp': 'image/bmp', 'a.pdf': 'application/pdf',
    'a.mp3': 'audio/mpeg', 'a.m4a': 'audio/mp4', 'a.wav': 'audio/wav', 'a.aac': 'audio/aac', 'a.ogg': 'audio/ogg', 'a.flac': 'audio/flac', 'a.opus': 'audio/opus', 'a.webm': 'audio/webm', 'a.aiff': 'audio/aiff',
    'a.txt': 'text/plain', 'notes.MD': 'text/markdown', 'a.markdown': 'text/markdown', 'a.csv': 'text/csv', 'a.html': 'text/html', 'a.xml': 'text/xml', 'a.rtf': 'text/rtf', 'a.css': 'text/css', 'a.js': 'text/javascript',
    // Gemini turns away the types subtitles have of their own.
    'a.log': 'text/plain', 'a.json': 'text/plain', 'a.srt': 'text/plain', 'a.vtt': 'text/plain', 'a.tsv': 'text/plain',
  }
  for (const [name, type] of Object.entries(types)) {
    expect(mediaTypeOf({ name, type: '' })).toBe(type)
    expect(accept).toContain('.' + name.split('.')[1].toLowerCase())
  }
  expect(new Set(Object.values(types))).toEqual(new Set(mediaTypes))
})

test('a name beats a bad guess at the type, and a type stands in for a missing name', () => {
  expect(mediaTypeOf({ name: 'rows.csv', type: 'application/vnd.ms-excel' })).toBe('text/csv')
  expect(mediaTypeOf({ name: 'memo.webm', type: 'video/webm' })).toBe('audio/webm')
  expect(mediaTypeOf({ name: 'blob', type: 'audio/webm;codecs=opus' })).toBe('audio/webm')
  expect(mediaTypeOf({ name: 'voice', type: 'audio/x-m4a' })).toBe('audio/mp4')
  for (const name of ['a.gif', 'a.svg', 'a.exe', 'a.docx', 'README']) expect(mediaTypeOf({ name, type: '' })).toBeUndefined()
  expect(mediaTypeOf({ name: 'a.svg', type: 'image/svg+xml' })).toBeUndefined()
})

test('videos are turned away in their own words, including one inside a WebM', () => {
  for (const name of ['a.mp4', 'a.mov', 'a.mpeg', 'a.avi', 'a.3gp', 'a.flv', 'a.wmv']) {
    expect(mediaTypeOf({ name, type: '' })).toBeUndefined()
    expect(isVideo({ name, type: '' })).toBe(true)
  }
  expect(isVideo({ name: 'clip', type: 'video/mp4' })).toBe(true)
  expect(isVideo({ name: 'a.gif', type: 'image/gif' })).toBe(false)
  const webm = (codec: string) => bytes('\x1a\x45\xdf\xa3....webm....' + codec + '....')
  expect(sniff('audio/webm', webm('A_OPUS'))).toBe('match')
  expect(sniff('audio/webm', webm('V_VP9....A_OPUS'))).toBe('video')
  expect(fileProblems.video).toContain('Videos aren’t supported')
})

test('the bytes have to agree with the type', () => {
  const real: Partial<Record<MediaType, string>> = {
    'image/png': '\x89PNG\r\n\x1a\n..', 'image/jpeg': '\xff\xd8\xff\xe0', 'image/webp': 'RIFF0000WEBPVP8 ', 'image/bmp': 'BM....', 'application/pdf': '\n%PDF-1.7',
    'audio/mpeg': '\xff\xfb\x90\x00', 'audio/mp4': '\0\0\0\x1cftypM4A ', 'audio/wav': 'RIFF0000WAVEfmt ', 'audio/aac': '\xff\xf1\x5c\x40', 'audio/ogg': 'OggS\0',
    'audio/opus': 'OggS\0', 'audio/flac': 'fLaC\0', 'audio/webm': '\x1a\x45\xdf\xa3', 'audio/aiff': 'FORM\0\0\0\0AIFC', 'text/html': '<p>Hi</p>',
  }
  for (const [type, head] of Object.entries(real) as [MediaType, string][]) {
    expect(sniff(type, bytes(head))).toBe('match')
    if (type !== 'text/html') expect(sniff(type, bytes('<script>alert(1)</script>'))).toBe('mismatch')
  }
  expect(sniff('audio/mpeg', bytes('ID3\x04'))).toBe('match')
  // An AAC frame and an MP3 frame differ by two bits.
  expect(sniff('audio/mpeg', bytes('\xff\xf1\x5c\x40'))).toBe('mismatch')
  expect(sniff('audio/aac', bytes('\xff\xfb\x90\x00'))).toBe('mismatch')
  expect(sniff('text/plain', bytes('MZ\0\0'))).toBe('mismatch')
  expect(sniff('text/plain', bytes('\xff\xfe'))).toBe('mismatch')
  expect(sniff('text/markdown', new TextEncoder().encode('# Été'))).toBe('match')
})

test('limits and labels are the ones people are told', () => {
  expect(maxBytes).toEqual({ image: 10_000_000, pdf: 25_000_000, audio: 25_000_000, text: 1_000_000 })
  expect(fileProblems.pdf).toContain('25 MB')
  expect(fileProblems.text).toContain('1 MB')
  expect([sizeLabel(12), sizeLabel(48_300), sizeLabel(2_000_000), sizeLabel(2_340_000)]).toEqual(['1 KB', '48 KB', '2 MB', '2.3 MB'])
  expect(typeLabel({ name: 'rows.tsv', mediaType: 'text/plain' })).toBe('TSV')
  // A BMP is stored as the PNG it was redrawn as.
  expect(typeLabel({ name: 'scan.bmp', mediaType: 'image/png' })).toBe('PNG')
  expect(endingOf('pasted', 'text/javascript')).toBe('js')
})

test('progress reported after a file is stored does not make it wait again', () => {
  const file = { name: 'a.pdf', mediaType: 'application/pdf' as const }
  const drafts = [{ key: 1, file }, { key: 2, file, progress: 0.2 }]
  expect(advance(advance(drafts, 1, 1), 2, 0.6)).toEqual([{ key: 1, file }, { key: 2, file, progress: 0.6 }])
})
