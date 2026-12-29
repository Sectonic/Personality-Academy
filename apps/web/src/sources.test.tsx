import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { MessageView } from './chat'
import { citationStream } from './server/citations'
import { addSources, type WebSource } from './server/grounding'
import type { BotMessage } from './threads'

const redirect = 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc'
const id = 'dQw4w9WgXcQ'
const watch = 'https://www.youtube.com/watch?v=' + id
const step = { groundingChunks: [{ web: { uri: redirect, title: 'youtube.com' } }] }
const saved = { kind: 'webSources' as const, links: [{ title: 'youtube.com', url: redirect }], suggestions: ['<div>Search for the official video</div>'] }

function render(text: string, extra: Partial<BotMessage> = {}) {
  const message: BotMessage = { id: 'r', role: 'bot', seq: 2, status: 'done', text, ...extra }
  return renderToStaticMarkup(<MessageView message={message} fresh={message.status === 'streaming'} />)
}

test('saved source cards leave no chips, suggestion iframe or empty wrapper', () => {
  expect(render('Reply', { visual: saved })).toBe(render('Reply'))
  expect(render('Reply', { visuals: [saved] })).toBe(render('Reply'))
})

test('a direct video needs no exact source match, including in a tight list', () => {
  const text = citationStream('', () => []).push('- [Official video](' + watch + ')', true)
  const out = render(text)
  expect(out).toContain('href="' + watch + '"')
  expect(out).toContain('/embed/' + id)
  expect(out).not.toContain('unverified link omitted')
})

test('streamed direct links, Google redirects and citation keys play in chat and after reload', async () => {
  const links: WebSource[] = []
  const requests: string[] = []
  await addSources(links, step, undefined, async (url, init) => {
    requests.push(url.href + ' ' + init.redirect)
    return Response.redirect(watch)
  })
  expect(requests).toEqual([redirect + ' manual'])
  for (const url of [watch, 'https://youtu.be/' + id, redirect]) {
    const stream = citationStream('Can you find the official music video?', () => links)
    const input = 'Here’s [Rick Astley – Never Gonna Give You Up](' + url + ') [W1].'
    const text = [...input].map(c => stream.push(c)).join('') + stream.push('', true)
    for (const out of [render(text, { status: 'streaming' }), render(text, { visuals: [saved] })]) {
      expect(out).toContain('href="' + (url === redirect ? watch : url) + '"')
      expect(out).toContain('href="' + watch + '"')
      expect(out.match(/<iframe/g)).toHaveLength(1)
      expect(out).toContain('src="https://www.youtube-nocookie.com/embed/' + id + '"')
      expect(out).not.toMatch(/unverified link omitted|srcDoc|Sources from the web|Search for the official video|vertexaisearch/)
    }
  }
  expect(render(citationStream('', () => links).push('Watch it here [W1].', true))).toContain('/embed/' + id)
})

test('failed and non-video redirects stay clickable and a lookalike host never plays', async () => {
  for (const request of [async () => Response.redirect('https://fake.test'), async () => { throw Error('timeout') }]) {
    const links: WebSource[] = []
    await addSources(links, step, undefined, request)
    const lookalike = 'https://www.youtube.com.fake.test/watch?v=' + id
    const out = render(citationStream('', () => links).push('[W1] ' + lookalike, true))
    expect(out).toContain('href="' + redirect + '"')
    expect(out).toContain('href="' + lookalike + '"')
    expect(out).not.toContain('<iframe')
  }
})

// Sent whole, and one character at a time as the hardest way a stream can split it.
const written = (text: string, question = '') => {
  const stream = citationStream(question, () => [])
  const whole = citationStream(question, () => []).push(text, true)
  expect([...text].map((c) => stream.push(c)).join('') + stream.push('', true)).toBe(whole)
  return whole
}

test('a citation key right after an https address still resolves', () => {
  const text = citationStream('', () => [{ url: 'https://source.test/a' }]).push('(https://example.test/a)[W1]', true)
  expect(text).toBe('(https://example.test/a)[W1](<https://source.test/a>)')
})

test('any https link or picture reaches the reader exactly as written', () => {
  for (const text of [
    'See [the interview](https://example.test/a/b?q=1&r=%20x#part).',
    '![Ada Lovelace](https://images.example.test/ada.png)',
    '![Ada](https://images.example.test/ada.png "Ada Lovelace") and [more](<https://example.test/a>)',
    'Bare https://example.test/wiki/Animal_(OPS), then **https://example.test/b**.',
    '[![Ada](https://images.example.test/ada.png)](https://example.test/ada)',
    'https://archive.example.test/2020/http://example.test/www.page',
    '[Filter](https://example.test/list?site[]=www.example.test&to[]=http://example.test&p=2) https://[2001:db8::1]/a',
    'HTTPS://EXAMPLE.TEST/Up https://bücher.example.test/ü https://example.test:8443/x',
    '| Who | Link |\n| --- | --- |\n| Ada | [page](https://example.test/ada) |',
  ])
    expect(written(text)).toBe(text)
  const out = render(written('[Interview](https://example.test/a) ![Ada Lovelace](https://images.example.test/ada.png)'))
  expect(out).toContain('href="https://example.test/a"')
  expect(out).toMatch(/<img[^>]*src="https:\/\/images\.example\.test\/ada\.png"/)
})

test('an address that is not https is left out unless the person wrote it', () => {
  const omitted = '[unverified link omitted]'
  expect(written('[a](http://example.test/a) www.example.test mailto:a@example.test.')).toBe(`[a](${omitted}) ${omitted} ${omitted}.`)
  expect(written('![a](http://example.test/a.png) https://example.test/b')).toBe(`![a](${omitted}) https://example.test/b`)
  // One right after an https address is still judged on its own.
  expect(written('|https://example.test/a|http://example.test/b|www.example.test|')).toBe(`|https://example.test/a|${omitted}|${omitted}|`)
  expect(written('[a](https://example.test/a)[b](http://example.test/b)')).toBe(`[a](https://example.test/a)[b](${omitted})`)
  expect(written('Yes, http://example.test/a.', 'Is http://example.test/a good?')).toBe('Yes, http://example.test/a.')
})

test('no script, data or file address in a reply becomes a link or a picture', () => {
  for (const url of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'java&#115;cript:alert(1)', 'javascript:alert(1)//https://example.test', 'vbscript:x', 'data:text/html,x', 'data:image/svg+xml;base64,AAAA', 'blob:https://example.test/x', 'file:///etc/passwd', '//example.test/x'])
    for (const out of [render(written(`[bad](${url}) ![worse](${url})`)), render(written(`[bad](<${url}>) ![worse](<${url}>)`), { status: 'streaming' })]) {
      expect(out).toContain('bad')
      expect(out).toContain('worse')
      expect(out).not.toMatch(/<a |<img/)
    }
})
