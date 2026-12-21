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

test('failed and non-video redirects stay clickable without approving other destinations', async () => {
  for (const request of [async () => Response.redirect('https://fake.test'), async () => { throw Error('timeout') }]) {
    const links: WebSource[] = []
    await addSources(links, step, undefined, request)
    const text = citationStream('', () => links).push('[W1] https://www.youtube.com.fake.test/watch?v=' + id, true)
    expect(render(text)).toContain('href="' + redirect + '"')
    expect(text).toContain('[unverified link omitted]')
    expect(render(text)).not.toContain('<iframe')
  }
})
