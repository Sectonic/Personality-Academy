import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { shareCardSvg, titleLines } from './server/share-card'
import { SharedConversation, SharedUnavailable } from './share'
import type { Message } from './threads'

const messages: Message[] = [
  { id: 'm1', seq: 0, role: 'user', text: 'Who is Keanu Reeves?', queued: false },
  { id: 'm2', seq: 0, role: 'bot', status: 'done', text: 'He is typed **FF Ti/Se CS/P(B)**.', visuals: [{ kind: 'types', subjects: [{ kind: 'animals', order: 'CSPB' }] }] },
  { id: 'm3', seq: 0, role: 'bot', status: 'stopped', text: 'Half an answer.' },
]

test('a shared chat is the whole conversation, to read and nothing more', () => {
  const out = renderToStaticMarkup(<SharedConversation snapshot={{ title: 'Keanu Reeves', createdAt: '2026-12-19T10:00:00.000Z', messages }} />)
  expect(out).toMatch(/<h1[^>]*>Keanu Reeves<\/h1>/)
  expect(out).toContain('Who is Keanu Reeves?')
  expect(out).toMatch(/<strong[^>]*>FF Ti\/Se CS\/P\(B\)<\/strong>/)
  expect(out).toContain('CS/P(B)')
  // Nothing to write with, nothing to retry, nothing of the owner's: no composer, no menus, no share control.
  expect(out).not.toMatch(/<textarea|<form|Retry|Share this chat|Rename|Delete|New chat|messages today/)
  // The ways out are the site itself.
  expect(out).toContain('href="/app"')
  expect(out).toContain('href="/"')
})

test('a link that was taken back says so plainly', () => {
  const out = renderToStaticMarkup(<SharedUnavailable />)
  expect(out).toMatch(/<h1[^>]*>This link no longer works<\/h1>/)
  expect(out).toContain('href="/app"')
  expect(out).not.toMatch(/<textarea|<form/)
})

test('the card for a link is one bold face, the right size, and safe whatever the title says', () => {
  const card = shareCardSvg('A title with <b>tags</b> & "quotes" \u0000 in it')
  expect(card).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="1200" height="630" viewBox="0 0 1200 630"/)
  expect([...new Set([...card.matchAll(/font-family="([^"]*)"/g)].map((m) => m[1]))]).toEqual(['Manrope'])
  expect([...new Set([...card.matchAll(/font-weight="([^"]*)"/g)].map((m) => m[1]))]).toEqual(['700'])
  // A title is text, never markup, and characters XML cannot hold are dropped.
  expect(card).not.toMatch(/<b>|<script/)
  expect(card).not.toContain('\u0000')
  expect(card).toContain('&lt;b&gt;tags&lt;/b&gt;')
  expect(card).toContain('&amp;')
  expect(card).toContain('Shared to you')
  // With no title it is the homepage's card.
  const home = shareCardSvg()
  expect(home).toContain('>Personality Made Simple<')
  expect(home).toContain('>Unfold the Spectrum of Personality Through a Scientific Perspective<')
  expect(home).not.toContain('Shared to you')
  // Both cards are the landing hero: the brand small at the top left, the words centred, the arcs of
  // the horizon, and the travelling light caught on the outer arc. No large mark behind the words.
  for (const made of [home, card]) {
    expect(made).toContain('>Personality Academy<')
    expect(made).toContain('text-anchor="middle"')
    expect(made.match(/<circle /g)).toHaveLength(7)
    expect(made).toContain('url(#streak)')
    expect(made.match(/scale\(/g)).toHaveLength(3) // two flattened glows, and one small mark
    expect(made).not.toMatch(/opacity="0\.16"|scale\(0\.6/)
  }
  // A shared chat's title stands where the homepage headline does.
  expect(card).not.toContain('Personality Made Simple')
  expect(shareCardSvg('   ')).toBe(home)
  // It is the same for the same title: nothing in it depends on the time or the place.
  expect(shareCardSvg('Same')).toBe(shareCardSvg('Same'))
})

test('a title is set as large as it can be: big when it is short, smaller only as far as a long one needs', () => {
  const sizes = (svg: string) => [...svg.matchAll(/<text x="600"[^>]*font-size="(\d+)"/g)].map((m) => Number(m[1]))
  // An ordinary question fills the card in three balanced lines.
  const question = shareCardSvg('How do Will Smith and Keanu Reeves compare on traits?')
  expect(sizes(question).slice(0, 3).every((size) => size >= 84 && size <= 90)).toBe(true)
  // The homepage headline keeps its size, and the longest title stays readable.
  expect(sizes(shareCardSvg())[0]).toBe(80)
  const long = sizes(shareCardSvg('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen'))
  expect(long[0]).toBeGreaterThanOrEqual(54)
  expect(long[0]).toBeLessThan(84)
  // The line under the title is never pushed off the card.
  for (const svg of [question, shareCardSvg('A'), shareCardSvg('one two three four five six seven eight nine ten eleven twelve thirteen fourteen')]) expect(Math.max(...[...svg.matchAll(/<text x="600" y="([\d.]+)"/g)].map((m) => Number(m[1])))).toBeLessThan(590)
})

test('a long title is broken into at most three lines and never runs off the card', () => {
  expect(titleLines('How do Will Smith and Keanu Reeves compare?')).toEqual(['How do Will Smith and', 'Keanu Reeves compare?'])
  const long = titleLines('one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty')
  expect(long).toHaveLength(3)
  expect(long.every((line) => line.length <= 27)).toBe(true)
  expect(long[2].endsWith('…')).toBe(true)
  expect(titleLines('Supercalifragilisticexpialidociouslylongsingleword')[0].length).toBeLessThanOrEqual(26)
  expect(titleLines('  ')).toEqual([])
})
