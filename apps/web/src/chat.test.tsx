import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { wordless } from './attachments'
import { MessageView, ReplyStatus, followTo } from './chat'
import { accountMarker, discordMarker, typeMarker } from './inline'
import { offersFor } from './limits'
import type { LimitPrompt } from './limits'
import type { Usage } from './contracts'
import type { UserMessage } from './threads'
import type { BotMessage } from './threads'

const order = (o: 'SCBP' | 'PBCS' | 'BPSC'): NonNullable<BotMessage['visual']> => ({ kind: 'types', subjects: [{ kind: 'animals', order: o }] })
const reply = (over: Partial<BotMessage>): BotMessage => ({ id: 'm7', seq: 0, role: 'bot', text: '', status: 'done', ...over })
const html = (message: BotMessage, busy = false) => renderToStaticMarkup(<MessageView message={message} fresh={false} busy={busy} />)
// Where each thing first appears, so their order on the page can be read off.
const sequence = (out: string, things: string[]) => things.map((thing) => [thing, out.indexOf(thing)] as const).sort((a, b) => a[1] - b[1]).map(([thing, at]) => (at < 0 ? `missing ${thing}` : thing))

test('a reply places each card where its words say, in order, and cards with no place follow the last words', () => {
  const out = html(reply({ text: 'First.\n\n<!--visual-->\n\nSecond.\n\n<!--visual-->\n\nThird.', visuals: [order('SCBP'), order('PBCS'), order('BPSC')] }))
  expect(sequence(out, ['First.', 'SC/B(P)', 'Second.', 'PB/C(S)', 'Third.', 'BP/S(C)'])).toEqual(['First.', 'SC/B(P)', 'Second.', 'PB/C(S)', 'Third.', 'BP/S(C)'])
  expect(out).not.toContain('visual--')
})

test('a reply saved with one card and no place for it reads as before: its words, then the card', () => {
  const out = html(reply({ text: 'Only words.', visual: order('SCBP') }))
  expect(sequence(out, ['Only words.', 'SC/B(P)'])).toEqual(['Only words.', 'SC/B(P)'])
  // The newer list wins when a reply carries both.
  const both = html(reply({ text: 'Words.', visual: order('SCBP'), visuals: [order('PBCS')] }))
  expect(both).toContain('PB/C(S)')
  expect(both).not.toContain('SC/B(P)')
})

test('while a reply is arriving a place whose card is not here yet is simply empty, and a half-written place never shows', () => {
  const waiting = html(reply({ status: 'streaming', text: 'First.\n\n<!--visual-->\n\nSecond so far', visuals: [] }))
  expect(sequence(waiting, ['First.', 'Second so far'])).toEqual(['First.', 'Second so far'])
  const partial = html(reply({ status: 'streaming', text: 'First.\n\n<!--vis' }))
  expect(partial).toContain('First.')
  expect(partial).not.toMatch(/&lt;!--|<!--vis/)
  expect(html(reply({ status: 'thinking' }))).toContain('Thinking')
})

test('a stopped reply keeps its words and shows no card', () => {
  const out = html(reply({ status: 'stopped', text: 'Half an answer.\n\n<!--visual-->', visuals: [order('SCBP')] }))
  expect(out).toContain('Half an answer.')
  expect(out).toContain('Stopped')
  expect(out).not.toContain('SC/B(P)')
})

test('a reply that failed can be asked for again, but not while another reply is running', () => {
  const failed = html(reply({ status: 'error', text: 'The model is busy right now.' }))
  expect(failed).toContain('The model is busy right now.')
  expect(failed).toMatch(/<button[^>]*>Retry<\/button>/)
  expect(failed).not.toMatch(/<button[^>]*disabled=""[^>]*>Retry/)
  expect(html(reply({ status: 'error', text: 'The model is busy right now.' }), true)).toMatch(/<button[^>]*disabled=""[^>]*>Retry<\/button>/)
  // Running out of messages is not something trying again fixes.
  expect(html(reply({ status: 'limit', text: 'You’ve used all 50 messages for today.' }))).not.toContain('Retry')
  // A finished reply needs no second try.
  expect(html(reply({ text: 'All here.' }))).not.toContain('Retry')
})

test('a stopped reply offers the same second try beside the word Stopped', () => {
  const out = html(reply({ status: 'stopped', text: 'Half an answer.' }))
  expect(out).toMatch(/Stopped<button[^>]*>Retry<\/button>/)
  expect(html(reply({ status: 'stopped', text: 'Half an answer.' }), true)).toMatch(/<button[^>]*disabled=""[^>]*>Retry/)
})

test('a note about something being tried again is said while the reply is arriving, and gone once it has', () => {
  const note = { notice: 'A chart couldn’t load. Trying again…' } as Partial<BotMessage>
  for (const status of ['thinking', 'streaming'] as const) expect(html(reply({ status, text: status === 'streaming' ? 'So far.' : '', ...note }))).toMatch(/<p role="status"[^>]*>A chart couldn’t load\. Trying again…<\/p>/)
  for (const status of ['done', 'stopped', 'error'] as const) expect(html(reply({ status, text: 'Words.', ...note }))).not.toContain('Trying again')
})

test('a reply that is arriving only ever takes the thread forwards', () => {
  // Just sent: follow the reply down until its question is at the top, then stop, so a long answer is read from its start.
  expect(followTo('asked', 0, 300, 900)).toBe(300)
  expect(followTo('asked', 300, 1400, 900)).toBe(900)
  expect(followTo('asked', 900, 2600, 900)).toBeNull()
  // The reader went to the very end while it was still arriving: stay at the end as more comes. It is
  // never taken back up to the question, which is what used to happen.
  expect(followTo('end', 2600, 2900, 900)).toBe(2900)
  expect(followTo('asked', 2600, 2900, 900)).toBeNull()
  // The reader is reading higher up: nothing moves, however much arrives.
  expect(followTo(null, 400, 5000, 900)).toBeNull()
  // Already there, or content that got shorter: never backwards.
  expect(followTo('end', 2900, 2900, 900)).toBeNull()
  expect(followTo('end', 2900, 2500, 900)).toBeNull()
})

test('a long question is folded with a control to open it, and every word of it is still in the page', () => {
  const asked = (text: string, queued = false): UserMessage => ({ id: 'm1', seq: 0, role: 'user', text, queued })
  const view = (message: UserMessage) => renderToStaticMarkup(<MessageView message={message} fresh={false} />)
  const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i + 1} of a long question.`).join(' ')
  const out = view(asked(long))
  expect(out).toContain(long)
  expect(out).toContain('line-clamp-6')
  const control = /<button[^>]*>/.exec(out)![0]
  expect(control).toContain('aria-expanded="false"')
  expect(control).toMatch(/aria-controls="[^"]+"/)
  expect(out).toMatch(/<p[^>]*id="[^"]+"/)
  expect(out).toContain('Show more')
  // A short question has nothing to open, and keeps its line breaks.
  const short = view(asked('Two lines\nof question.'))
  expect(short).not.toContain('<button')
  expect(short).toContain('whitespace-pre-wrap')
  // Many short lines are long too. A queued question folds the same way and still says it is queued.
  expect(view(asked(Array.from({ length: 12 }, (_, i) => `line ${i}`).join('\n')))).toContain('Show more')
  const queued = view(asked(long, true))
  expect(queued).toContain('Show more')
  expect(queued).toContain('Queued')
  expect(queued).not.toContain('data-asked')
})

test('files sit above the bubble, and files sent without a word have no bubble', () => {
  const attachments = [{ name: 'guide.pdf', mediaType: 'application/pdf' as const, size: 1000, path: 'chat/x' }]
  const view = (text: string, files?: typeof attachments) => renderToStaticMarkup(<MessageView message={{ id: 'm', seq: 1, role: 'user', text, queued: false, attachments: files }} fresh={false} />)
  const both = view('What is this?', attachments)
  expect(sequence(both, ['data-asked', 'guide.pdf', 'surface-bubble', 'What is this?'])).toEqual(['data-asked', 'guide.pdf', 'surface-bubble', 'What is this?'])
  expect(both).toMatch(/<\/ul><div class="[^"]*surface-bubble/)
  const alone = view(wordless, attachments)
  expect(alone).toContain('guide.pdf')
  expect(alone).not.toContain('surface-bubble')
  expect(alone).not.toContain(wordless)
  // Those words are only left out when they stand in for none.
  expect(view(wordless)).toContain('surface-bubble')
})

test('a chat someone else is reading offers nothing that asks, retries or writes', () => {
  const view = (message: BotMessage) => renderToStaticMarkup(<MessageView message={message} fresh={false} readOnly />)
  expect(view(reply({ status: 'error', text: 'The model is busy right now.' }))).not.toContain('Retry')
  expect(view(reply({ status: 'stopped', text: 'Half an answer.' }))).not.toContain('Retry')
  // An older reply's follow-up prompts are the owner's to press, not a reader's.
  const legacy = view(reply({ text: 'Here it is.', visual: { kind: 'type', of: 'example' } }))
  expect(legacy).toContain('OPS type chart')
  expect(legacy).not.toMatch(/Compare with another|Explain a part/)
  expect(html(reply({ text: 'Here it is.', visual: { kind: 'type', of: 'example' } }))).toContain('Compare with another')
  // The words and the cards are all still there.
  const full = view(reply({ text: 'First.\n\n<!--visual-->\n\nSecond.', visuals: [order('SCBP')] }))
  expect(sequence(full, ['First.', 'SC/B(P)', 'Second.'])).toEqual(['First.', 'SC/B(P)', 'Second.'])
})

test('daily and network limits offer a direct Discord invite without retry or email', () => {
  for (const text of ['You’ve used all 50 messages for today.', 'This network has reached its daily message limit.']) {
    const notice = html(reply({ status: 'limit', text }))
    expect(notice).toContain(text)
    expect(notice).toContain('href="https://discord.com/invite/s4v5yQdnE9"')
    expect(notice.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ')).toContain('Keep the conversation going with our community')
    expect(notice).not.toMatch(/mailto:|Retry/)
  }
})

test('each kind of limit offers the next step that applies', () => {
  const view = (offer: LimitPrompt) => renderToStaticMarkup(<MessageView message={reply({ status: 'limit', text: 'Limit.' })} fresh={false} offer={offer} />)
  const words = (offer: LimitPrompt) => view(offer).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
  const invite = 'href="https://discord.com/invite/s4v5yQdnE9"'

  expect(words('signup')).toContain('Create a free account for 50 messages a day')
  expect(view('signup')).not.toContain(invite)

  expect(words('connect')).toContain('Join the PA Discord server and connect your Discord account to get 200 messages a day.')
  expect(view('connect')).toContain(invite)
  expect(view('connect')).toMatch(/<button[^>]*>.*Connect Discord<\/button>/)

  expect(words('join')).toContain('Your Discord is connected. Join the PA Discord server, then re-check in Settings to get 200 messages a day.')
  expect(view('join')).toContain(invite)
  expect(view('join')).toMatch(/<button[^>]*>Open Settings<\/button>/)

  expect(words('unlocked')).toContain('now have 200 messages a day. Send your message again')
  expect(view('unlocked')).not.toContain(invite)

  expect(words('community')).toContain('Keep the conversation going with our community')
  expect(view('community')).toContain(invite)
  expect(words('community')).not.toMatch(/200|Connect/)
})

test('offers in the middle of a reply are drawn for whoever can use them, once each, and never shown as markup', () => {
  const text = `You have a few options.\n\n${accountMarker}\n\nThen this.\n\n${discordMarker}\n\n${typeMarker}\n\n${accountMarker}\n\nThat is all.`
  const base: Usage = { used: 3, limit: 50, resetAt: '2099-01-01', mode: 'gemini', accounts: true }
  const view = (usage: Usage, extra: object = {}) => {
    const { account, discord } = offersFor(usage)
    return renderToStaticMarkup(<MessageView message={reply({ text })} fresh={false} canJoin={account} canConnect={discord} onSettings={() => {}} onPutInType={usage.email ? () => {} : undefined} {...extra} />)
  }
  const shown = (out: string) => ['Create free account', 'Connect Discord', 'Put in your type'].filter((label) => out.includes(label))
  const member = { ...base, email: 'a@example.test' }
  const guest = view(base)
  expect(shown(guest)).toEqual(['Create free account'])
  expect(guest.match(/href="\/account\?mode=signup/g)).toHaveLength(1)
  expect(sequence(guest, ['Then this.', 'Create free account', 'You have a few'])).toEqual(['You have a few', 'Create free account', 'Then this.'])
  expect(shown(view({ ...member, discord: 'unlinked' }))).toEqual(['Connect Discord', 'Put in your type'])
  for (const discord of ['linked', 'verified', undefined] as const) expect(shown(view({ ...member, discord }))).toEqual(['Put in your type'])
  // A site without accounts, and anyone reading a shared copy, is offered nothing.
  expect(shown(view({ ...base, accounts: false }))).toEqual([])
  for (const out of [guest, view({ ...member, discord: 'unlinked' }), view(base, { readOnly: true })]) expect(out).not.toMatch(/&lt;!--|create-account|connect-discord|put-in-type/)
  expect(shown(view({ ...member, discord: 'unlinked' }, { readOnly: true }))).toEqual([])
  for (const marker of [accountMarker, discordMarker])
    for (let n = 1; n < marker.length; n++) expect(html(reply({ status: 'streaming', text: 'Join?\n\n' + marker.slice(0, n) }))).not.toMatch(/&lt;/)
})

test('composer announces only the active reply, including tool work and retries', () => {
  const status = (message: BotMessage, busy = true) => renderToStaticMarkup(<ReplyStatus thread={{
    id: 'lesson', title: 'Chapter 1: What OPS claims', pinned: false, busy, entry: { kind: 'lesson', id: 'claims', covered: [] },
    messages: [{ role: 'user', id: 'q', seq: 1, text: 'Start', queued: false }, message],
  }} />)
  const waiting = reply({ status: 'thinking' })
  expect(status(waiting)).toContain('role="status" class="sr-only"')
  expect(status(waiting)).toContain('Preparing your lesson')
  expect(status({ ...waiting, steps: ['Looking up people'] })).toContain('Looking up people')
  expect(status({ ...waiting, notice: 'Retry' })).toContain('Trying again')
  expect(status(reply({ status: 'streaming', text: 'Hello' }))).toContain('Writing the reply')
  expect(status(waiting, false)).toBe('<div role="status" class="sr-only"></div>')
  for (const state of ['done', 'stopped', 'error', 'limit'] as const)
    expect(status(reply({ status: state }))).toBe('<div role="status" class="sr-only"></div>')
})

test('only fresh Markdown stages both parts of a chart', () => {
  const message = reply({ text: 'Try it.\n\n::checklist[blank]' })
  const live = renderToStaticMarkup(<MessageView message={message} fresh />)
  expect(live).toContain('data-live-reply="true"')
  expect(live).toContain('chart-coins')
  expect(live).toContain('inline-chart-preview')
  expect(html(message)).not.toContain('data-live-reply')
})
