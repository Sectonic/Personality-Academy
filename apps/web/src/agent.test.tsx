import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { ResultsCard, Types, filtersOf } from './agent'
import { UsageMeter } from './chat'
import { Composer, actionOf, lengthNote } from './composer'
import { AttachmentTray } from './AttachmentTray'
import { SentFiles, fitting } from './SentFiles'
import type { Page, Profile } from './contracts'
import { Photo, Spectra, TypingExercise, poleOf } from './diagrams'
import { traitHeights } from './trait-heights'
import { fromRecord, sideOf } from './profile'

const person = (id: number, over: Partial<Profile> = {}): Profile => ({
  id,
  name: `Person ${id}`,
  photo: `https://example.test/${id}.jpg`,
  links: [{ name: 'Interview', url: `https://example.test/watch/${id}` }],
  source: 'OPS Celebrity Archive',
  code: 'FF Ti/Se CS/P(B)',
  type: { mod: 'FF', saviors: ['Ti', 'Se'], order: 'CSPB', social: null },
  ...over,
})
const page = (total: number, shown: number, over: Partial<Page> = {}): Page => ({ query: { first: 'Ti', mod: 'FF' }, total, people: Array.from({ length: shown }, (_, i) => person(i + 1)), next: shown < total ? shown : null, ...over })
const labels = (html: string) => [...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1])

test('a photo holds its space, loads lazily, and shows initials when there is none', () => {
  const with_ = renderToStaticMarkup(<Photo src="https://example.test/a.jpg" name="Ada Lovelace" className="size-16" />)
  expect(with_).toMatch(/<img[^>]*src="https:\/\/example\.test\/a\.jpg"[^>]*alt="Ada Lovelace"[^>]*loading="lazy"/)
  expect(with_).toMatch(/<img[^>]*class="[^"]*opacity-0/)
  expect(with_).toContain('>AL<')
  const without = renderToStaticMarkup(<Photo src={null} name="Ada Lovelace" className="size-16" />)
  expect(without).not.toContain('<img')
  expect(without).toMatch(/role="img" aria-label="Ada Lovelace"/)
})

test('the filters the agent used read like a type code, in a fixed order', () => {
  expect(filtersOf({ mod: 'FF', first: 'Ni', second: 'Te', animals: 'BP/C(S)' })).toBe('FF Ni/Te BP/C(S)')
  expect(filtersOf({ name: 'ryan', first: 'Fi', mod: 'FF', social: 1 })).toBe('“ryan” FF Fi first · Social Type 1')
  expect(filtersOf({ second: 'Se' })).toBe('Se second')
  expect(filtersOf({})).toBe('')
})

test('results sit straight in the conversation: a filter line, the count and four cards, with nothing to scroll', () => {
  // Even when a reply carries a whole page, the thread shows four until the reader asks for more.
  const html = renderToStaticMarkup(<ResultsCard id="m1" page={page(128, 12)} />)
  expect(html).toContain('aria-label="128 people found for FF Ti first"')
  expect(html.replace(/<!-- -->/g, '')).toContain('128 people')
  expect(labels(html).filter((l) => l.endsWith('Open full type'))).toHaveLength(4)
  expect(html.match(/<img/g)).toHaveLength(4)
  expect(html).toContain('Show more')
  // Paging and "Show less" belong to the full view only.
  expect(html).not.toMatch(/Show less|aria-current|Next page/)
  expect(html).not.toMatch(/<input|<textarea|aria-expanded|overflow-y|overflow-auto|max-h-|surface-panel/)
  // Cards that are there from the start do not play an entrance.
  expect(html).not.toContain('animate-arrive')
})

test('a search that found no one says so beside its filters, and one that fits on a page offers no more', () => {
  const none = renderToStaticMarkup(<ResultsCard id="m2" page={page(0, 0)} />)
  expect(none).toContain('No one matches')
  expect(none).toContain('FF Ti first')
  expect(none).not.toContain('<button')
  const one = renderToStaticMarkup(<ResultsCard id="m3" page={page(1, 1)} />)
  expect(one).toContain('1 person')
  expect(one).not.toContain('Show more')
  // Four results are all shown already. A fifth is the first that needs the full view.
  expect(renderToStaticMarkup(<ResultsCard id="m4" page={page(4, 4)} />)).not.toContain('Show more')
  expect(renderToStaticMarkup(<ResultsCard id="m5" page={page(5, 4)} />)).toContain('Show more')
})

test('a profile draws the diagram when the type is complete, and says so plainly when it is not', () => {
  const full = renderToStaticMarkup(<Types sides={[{ person: fromRecord(person(7)) }]} />)
  expect(labels(full)).toContain('Person 7, FF Ti/Se CS/P(B). Open full type')
  expect(full).toContain('OPS type chart for FF Ti/Se CS/P(B)')
  expect(full).not.toContain('Social Type')
  expect(full).toMatch(/<a href="https:\/\/example\.test\/watch\/7" target="_blank" rel="noopener noreferrer"/)
  const partial = renderToStaticMarkup(<Types sides={[{ person: fromRecord(person(8, { type: null, code: 'F? ?i/Se', photo: null, links: [] })) }]} />)
  expect(partial).toContain('F? ?i/Se')
  expect(partial).toContain('Only part of this type is on record')
  expect(partial).not.toMatch(/OPS type chart|<img|<a /)
})

test('a record can only link or load pictures from ordinary web addresses', () => {
  const shown = fromRecord(person(9, { photo: 'javascript:alert(1)', links: [{ name: 'Bad', url: 'javascript:alert(1)' }, { name: 'Data', url: 'data:text/html,x' }, { name: 'Good', url: 'https://example.test/ok' }] }))
  expect(shown.photo).toBeNull()
  expect(shown.links).toEqual([{ name: 'Good', url: 'https://example.test/ok' }])
})

test('a pair shows both people, and a diagram only for the one whose type is complete', () => {
  const html = renderToStaticMarkup(<Types sides={[{ person: fromRecord(person(1)) }, { person: fromRecord(person(2, { type: null, code: 'M? Te/??' })) }]} />)
  expect(html.match(/OPS type chart/g)).toHaveLength(1)
  expect(html).toContain('M? Te/??')
  expect(labels(html).filter((l) => l.endsWith('Open full type'))).toHaveLength(2)
})

test('a bare type from the agent is drawn straight in the conversation, with or without a Social Type', () => {
  const plain = renderToStaticMarkup(<Types sides={[{ type: { mod: 'MF', saviors: ['Ti', 'Ne'], order: 'CPSB', social: null } }]} />)
  expect(plain).not.toContain('Social Type')
  // No panel and no padding of its own around the diagram and stack.
  expect(plain).not.toContain('surface-panel')
  expect(plain).toMatch(/^<div class="@container">/)
  // A person, who can be pressed, keeps their card.
  expect(renderToStaticMarkup(<Types sides={[{ person: fromRecord(person(7)) }]} />)).toMatch(/^<div class="surface-panel /)
  expect(renderToStaticMarkup(<Types sides={[{ type: { mod: 'MF', saviors: ['Ti', 'Ne'], order: 'CPSB', social: 3 } }]} />)).toContain('Social Type 3 of 4')
})

test('the usage meter reads as a count, names sample mode quietly, and says when it resets once used up', () => {
  const base = { limit: 50, resetAt: '2026-12-20T00:00:00.000Z' }
  const live = renderToStaticMarkup(<UsageMeter usage={{ ...base, used: 12, mode: 'gemini' }} />)
  expect(live).toContain('aria-label="Messages used today"')
  expect(live.replace(/<!-- -->/g, '')).toContain('12 of 50 messages today')
  expect(live).not.toMatch(/Sample replies|Resets/)
  expect(renderToStaticMarkup(<UsageMeter usage={{ ...base, used: 3, mode: 'local' }} />)).toContain('Sample replies')
  const out = renderToStaticMarkup(<UsageMeter usage={{ ...base, used: 50, mode: 'gemini' }} />)
  expect(out).toContain('Resets')
  expect(out.replace(/<!-- -->/g, '')).toContain('50 of 50 messages today')
})

test('one type view covers a person, a bare type and an Animal order on its own', () => {
  const who = renderToStaticMarkup(<Types sides={[sideOf({ kind: 'person', person: person(3) })]} />)
  expect(who).toContain('Person 3, FF Ti/Se CS/P(B). Open full type')
  expect(who).toContain('OPS type chart for FF Ti/Se CS/P(B)')
  const bare = renderToStaticMarkup(<Types sides={[sideOf({ kind: 'type', type: { mod: 'MF', saviors: ['Ti', 'Ne'], order: 'CPSB', social: null } })]} />)
  expect(bare).toContain('OPS type chart for MF Ti/Ne CP/S(B)')
  expect(bare).not.toMatch(/Open full type|<img/)
  // Stack only: the order's code and its four Animals, no diagram, no panel, no made-up functions.
  const stack = renderToStaticMarkup(<Types sides={[sideOf({ kind: 'animals', order: 'BPSC' })]} />)
  expect(stack).toContain('BP/S(C)')
  expect(stack).toContain('Animal stack, first to last')
  expect(stack.match(/<li/g)).toHaveLength(4)
  expect(stack).not.toMatch(/OPS type chart|surface-panel|fn-coin/)
})

test('several subjects of any kind sit side by side: people, type codes and bare orders, up to six', () => {
  const code = { kind: 'type', type: { mod: 'MM', saviors: ['Fe', 'Si'], order: 'BSCP', social: 2 } } as const
  const html = renderToStaticMarkup(<Types sides={[sideOf({ kind: 'person', person: person(1) }), sideOf(code)]} />)
  expect(labels(html)).toContain('Person 1, FF Ti/Se CS/P(B). Open full type')
  expect(html).toContain('OPS type chart for MM Fe/Si BS/C(P)')
  expect(html).toContain('Social Type 2 of 4')
  const orders = renderToStaticMarkup(<Types sides={[sideOf({ kind: 'animals', order: 'SCBP' }), sideOf({ kind: 'animals', order: 'PBCS' })]} />)
  expect(orders).toContain('SC/B(P)')
  expect(orders).toContain('PB/C(S)')
  expect(orders.match(/Animal stack, first to last/g)).toHaveLength(2)
  expect(orders).not.toContain('OPS type chart')
  // Nobody to press: no cards and no padding, only each subject's label over its stack, with room between.
  expect(orders).not.toMatch(/surface-panel|rounded-3xl|p-3\.5/)
  expect(orders).toContain('gap-x-6 gap-y-7')
  expect(orders.match(/grid-rows-subgrid/g)).toHaveLength(2)
  // Beside a person, a bare type has no card of its own but keeps the card's inset, so the two line up.
  expect(html.match(/surface-panel/g)).toHaveLength(1)
  expect(html.match(/p-3\.5 @\[420px\]\/types:p-\[18px\]/g)).toHaveLength(2)
  // Many: rows of two, then three, never a sideways scroller. A seventh is not drawn.
  const many = renderToStaticMarkup(<Types sides={[...Array.from({ length: 5 }, (_, i) => sideOf({ kind: 'person', person: person(i + 1) })), sideOf({ kind: 'animals', order: 'BPSC' }), sideOf({ kind: 'person', person: person(99) })]} />)
  expect(labels(many).filter((l) => l.endsWith('Open full type'))).toHaveLength(5)
  expect(many).toContain('BP/S(C)')
  expect(many).not.toContain('Person 99')
  expect(many).toMatch(/@\[420px\]\/types:grid-cols-2 @\[600px\]\/types:grid-cols-3/)
  // Every person is a card of their own, the bare order is not, and nothing wraps them.
  expect(many.match(/surface-panel/g)).toHaveLength(5)
  expect(many).not.toMatch(/^<div class="[^"]*surface-panel/)
  // A name wraps instead of being cut short.
  expect(many).toMatch(/\[overflow-wrap:anywhere\]">Person 1</)
  expect(many).not.toMatch(/overflow-x|overflow-auto|snap-/)
  expect(renderToStaticMarkup(<Types sides={[]} />)).toBe('')
})

test('trait spectrums: a card per trait with its percentage, rank and sixteen bars, lit where the type falls', () => {
  const row = { left: 'Introversion', right: 'Extroversion' }
  const pole = (low: number, high: number, best: number, worst: number, bins: number[]) => ({ low, high, best, worst, total: 512, bins })
  // An exact type: one percentage, one rank, one bar.
  const exact = { label: 'FF Ni/Te BP/C(S)', low: 88.1, high: 88.1, rightPole: pole(88.1, 88.1, 61, 61, [14]), leftPole: pole(11.7, 11.7, 452, 452, [1]) }
  expect(poleOf(row, exact, true)).toEqual({ bins: [14], percent: '88.1%', rank: '61st', total: '512', where: 'toward Extroversion' })
  expect(poleOf(row, exact, false)).toMatchObject({ bins: [1], percent: '11.7%', rank: '452nd' })
  // An incomplete type: a range of both, and every bar it could fall in. Bars outside 0 to 15 are dropped.
  const partial = { label: 'NiTe', low: 19.3, high: 92.8, rightPole: pole(19.3, 92.8, 37, 413, [3, 8, 10, 14, 99, -1, 8]) }
  expect(poleOf(row, partial, true)).toMatchObject({ bins: [3, 8, 10, 14], percent: '19.3%–92.8%', rank: '37th–413th' })
  // A row saved before poles existed: the bars its place falls in, mirrored for the left pole, and words instead of numbers.
  expect(poleOf(row, { label: 'Old', low: 50, high: 100 }, true)).toEqual({ bins: [8, 9, 10, 11, 12, 13, 14, 15], where: 'somewhere toward Extroversion' })
  expect(poleOf(row, { label: 'Old', low: 0, high: 0 }, false)).toEqual({ bins: [15], where: 'toward Introversion' })
  const ordinals = [1, 2, 3, 4, 11, 12, 13, 21, 112].map((n) => poleOf(row, { ...exact, rightPole: pole(1, 1, n, n, [0]) }, true).rank)
  expect(ordinals).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '112th'])

  const html = renderToStaticMarkup(
    <Spectra
      rows={[
        { ...row, points: [exact, partial, { label: 'Third', low: 1, high: 1 }, { label: 'Fourth', low: 2, high: 2 }, { label: 'Fifth', low: 3, high: 3 }] },
        ...Array.from({ length: 6 }, (_, i) => ({ left: `Left ${i}`, right: `Right ${i}`, points: [exact] })),
      ]}
    />,
  ).replace(/<!-- -->/g, '')
  // At most five traits and four subjects, whatever arrives. One card each, and nothing around them.
  expect(html.match(/role="group"/g)).toHaveLength(5)
  expect(html.match(/surface-panel/g)).toHaveLength(5)
  expect(html).not.toMatch(/^<div class="[^"]*surface-panel/)
  expect(html).not.toContain('Fifth')
  // The first subject's numbers show to begin with, on the right-hand pole, which can be turned over.
  expect(html).toContain('aria-label="Extroversion"')
  expect(html).toContain('aria-label="Extroversion. Show Introversion instead"')
  expect(html).toContain('>88.1%<')
  expect(html).toMatch(/Ranked <strong[^>]*>61st out of 512<\/strong>/)
  expect(html).toContain('>0%<')
  expect(html).toContain('>100%<')
  // Sixteen bars a card, at the Academy's heights for that pole, with only this type's bar lit.
  const first = html.slice(html.indexOf('role="group"'), html.indexOf('role="group"', html.indexOf('role="group"') + 1))
  const bars = [...first.matchAll(/<i style="height:([\d.]+)%" class="[^"]*?(bg-sky shadow|bg-sky\/16)/g)]
  expect(bars).toHaveLength(16)
  expect(bars.map((bar) => bar[2] === 'bg-sky shadow').indexOf(true)).toBe(14)
  expect(bars.filter((bar) => bar[2] === 'bg-sky shadow')).toHaveLength(1)
  expect(bars.map((bar) => Number(bar[1]) / 100).map((h) => Number(h.toFixed(4)))).toEqual(traitHeights.Extroversion.map((h) => Number(Math.max(0.08, h).toFixed(4))))
  // Several subjects do not multiply the cards. A row of names chooses whose numbers show, and every one is in the text.
  expect(html.match(/role="radio"/g)).toHaveLength(4)
  expect(html).toContain('aria-label="Whose numbers to show"')
  expect(html).toContain('<li>FF Ni/Te BP/C(S): 88.1%, ranked 61st out of 512</li>')
  expect(html).toContain('<li>NiTe: 19.3%–92.8%, ranked 37th–413th out of 512</li>')
  expect(html).toContain('<li>Third: toward Introversion</li>')
  // A subject with one bar of its own is marked under it. Two that share a bar sit side by side. One that
  // could be in several bars is not given a made-up place between them.
  // Each mark is inside the column of its own bar, so it is centred under it at every size.
  const columns = first.split('mt-0.5 flex h-3.5')[1].split('<span class="relative w-[3px]').slice(1)
  expect(columns).toHaveLength(16)
  const under = (n: number) => [...columns[n].matchAll(/margin-left:(-?[\d.]+)/g)].map((m) => Number(m[1]))
  expect(columns.map((_, n) => under(n).length)).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0])
  expect(under(14)).toEqual([0])
  expect(under(0)).toEqual([-4.5, 4.5])
  // Every card is one size: a fixed width, fixed heights for each part, and whole cards wrap.
  expect(html).toContain('flex flex-wrap gap-3')
  expect(html.match(/h-\[233px\] w-\[calc\(50%-6px\)\][^"]*rounded-\[15px\][^"]*@\[386px\]:w-\[187px\]/g)).toHaveLength(5)
  // Thin and tall, as the TypeChart drew it: a graph 85 high, bars 5 wide and 5 apart, never stretched to fill.
  expect(html.match(/flex h-\[85px\] items-end gap-1 @\[300px\]:gap-\[5px\]/g)).toHaveLength(5)
  expect(bars.every((bar) => /w-\[3px\] shrink-0 @\[300px\]:w-1 @\[386px\]:w-\[5px\]/.test(bar[0]))).toBe(true)
  expect(html).not.toContain('flex-1')
  expect(html).not.toMatch(/grid-cols-[2-9]|auto-fit|max-w-\[3/)
  // In chat the cards start at the left. The landing page can ask for them in the middle of their area.
  expect(html).not.toContain('justify-center')
  // There the row is two cards wide at most, so four cards are two and two. The cards keep their size.
  const centred = renderToStaticMarkup(<Spectra center rows={[{ ...row, points: [exact] }]} />)
  expect(centred).toContain('flex flex-wrap gap-3 mx-auto w-full max-w-[386px] justify-center')
  expect(centred).toMatch(/h-\[233px\] w-\[calc\(50%-6px\)\][^"]*:w-\[187px\]/)
  expect(html).not.toContain('max-w-[386px]')
  // The row of names is centred with them there, and stays at the left in chat.
  const chooser = (markup: string) => /<[^>]*role="radiogroup"[^>]*>/.exec(markup)![0]
  expect(chooser(renderToStaticMarkup(<Spectra center rows={[{ ...row, points: [exact, partial] }]} />))).toContain('flex flex-wrap gap-1.5 justify-center')
  expect(chooser(html)).toContain('flex flex-wrap gap-1.5')
  expect(chooser(html)).not.toContain('justify-center')
  // A trait the Academy has no bars for still draws, with level bars. One subject needs no chooser.
  const lone = renderToStaticMarkup(<Spectra rows={[{ left: 'Unknown', right: 'Other', points: [exact] }]} />)
  expect(lone).not.toContain('role="radio"')
  expect(lone.match(/height:50%/g)).toHaveLength(16)
  // A single card is the very same card: same width, same parts, the room for marks kept.
  expect(lone).toMatch(/h-\[233px\] w-\[calc\(50%-6px\)\][^"]*@\[386px\]:w-\[187px\]/)
  expect(lone).toContain('mt-0.5 flex h-3.5')
  expect(renderToStaticMarkup(<Spectra rows={[]} />)).toBe('')
})

test('the exercise works for any lesson the agent writes, not only the built-in case', () => {
  const html = renderToStaticMarkup(
    <TypingExercise
      exercise={{
        clues: [{ text: 'Rewrites the plan twice before starting.', prompted: false }],
        steps: [
          { clue: 0, question: 'Which Animal is this?', options: ['Sleep', 'Blast', 'Play'], answer: 'Sleep', why: 'Going back over what is known, for themselves.' },
          { clue: 7, question: 'And the second?', options: ['Yes', 'No'], answer: 'No', why: 'Because.' },
        ],
        read: 'Sleep first.',
      }}
    />,
  )
  expect(html).toContain('Rewrites the plan twice before starting.')
  expect(html).toContain('Which Animal is this?')
  expect(html.replace(/<!-- -->/g, '')).toContain('1/2')
  expect(html.match(/role="radio"/g)).toHaveLength(5)
  expect(html).toContain('Sleep first.')
  expect(html).not.toContain('camera')
  expect(html).toContain('aria-label="What you observed"')
  expect(html).toContain('Unprompted')
  // A question about an idea: its points were not observed, so nothing says how they came up.
  const idea = renderToStaticMarkup(<TypingExercise exercise={{ clues: [{ text: 'A Savior is a function you lean on.' }], steps: [{ clue: 0, question: 'How many Saviors are there?', options: ['Two', 'Four'], answer: 'Two', why: 'One observer and one decider.' }], read: 'Two Saviors.' }} />)
  expect(idea).toContain('A Savior is a function you lean on.')
  expect(idea).toContain('aria-label="What to consider"')
  expect(idea).not.toMatch(/Unprompted|When asked/)
  // Nothing to observe and nothing to ask still draws: the read alone.
  const bare = renderToStaticMarkup(<TypingExercise exercise={{ clues: [], steps: [], read: 'Just the read.' }} />)
  expect(bare).toContain('Just the read.')
  expect(bare).not.toContain('role="radio"')
})

test('the composer has one action button that sends, stops or queues, and never two', () => {
  expect(actionOf(false, '')).toBe('send')
  expect(actionOf(false, 'hello')).toBe('send')
  expect(actionOf(true, '')).toBe('stop')
  // Spaces and new lines are nothing typed: the button still stops.
  expect(actionOf(true, '  \n ')).toBe('stop')
  expect(actionOf(true, 'one more')).toBe('queue')
  // A file on its own is something to send.
  expect(actionOf(true, '', 1)).toBe('queue')
  const render = (busy: boolean, variant: 'hero' | 'inline' = 'inline') => renderToStaticMarkup(<Composer variant={variant} label="Message" placeholder="Ask" busy={busy} onSend={() => true} onStop={() => {}} />)
  const idle = render(false)
  expect(idle.match(/data-action=/g)).toHaveLength(1)
  const tag = (html: string) => /<button[^>]*data-action[^>]*>/.exec(html)![0]
  for (const part of ['type="submit"', 'aria-label="Send message"', 'title="Send message"', 'data-action="send"']) expect(tag(idle)).toContain(part)
  for (const part of ['type="submit"', 'aria-label="Ask"']) expect(tag(render(false, 'hero'))).toContain(part)
  // While a reply runs and nothing is typed it is Stop, and Stop is not the form's submit button.
  const running = render(true)
  expect(running.match(/data-action=/g)).toHaveLength(1)
  for (const part of ['type="button"', 'aria-label="Stop"', 'title="Stop"', 'data-action="stop"']) expect(tag(running)).toContain(part)
  // The same button in the same box either way: only what it shows changes.
  const box = (html: string) => /class="([^"]*)"/.exec(tag(html))![1].replace(/text-(ice|abyss)/, '')
  expect(box(running)).toBe(box(idle))
  expect(running.slice(running.indexOf('data-action')).match(/<svg/g)).toHaveLength(3)
})

test('the composer says nothing about length until the limit is near, then counts, then says it is over', () => {
  expect(lengthNote('a'.repeat(19_999))).toBeNull()
  expect(lengthNote('a'.repeat(24_120))).toMatchObject({ over: false, count: '24,120 / 25,000' })
  expect(lengthNote('a'.repeat(25_000))?.over).toBe(false)
  // Space at either end is never sent, so it never counts.
  expect(lengthNote('  ' + 'a'.repeat(25_000) + '\n')?.over).toBe(false)
  expect(lengthNote('a'.repeat(25_001))).toMatchObject({ over: true, count: '25,001 / 25,000' })
})

test('a row of sent files keeps to what fits, and squeezes names only to avoid showing one file', () => {
  const path = 'chat/x'
  const picture = { name: 'a.png', mediaType: 'image/png', path } as const
  const pdf = { name: 'a.pdf', mediaType: 'application/pdf', path } as const
  const audio = { name: 'a.mp3', mediaType: 'audio/mpeg', path } as const
  const three = [picture, pdf, audio], four = [...three, pdf]
  // The chat column on a desktop, then on phones 390 and 320 wide.
  expect([three, four, [pdf, pdf, pdf, pdf]].map((files) => fitting(files, 720))).toEqual([3, 3, 4])
  expect([[picture, pdf], [picture, audio], three, four].map((files) => fitting(files, 350))).toEqual([2, 2, 2, 2])
  expect([[audio], [audio, pdf, pdf], [audio, audio]].map((files) => fitting(files, 350))).toEqual([1, 1, 1])
  expect([[picture, pdf], three].map((files) => fitting(files, 280))).toEqual([2, 1])
  // A wider row never shows fewer.
  for (let room = 200, last = 0; room < 1000; room += 4) {
    const count = fitting(four, room)
    expect(count).toBeGreaterThanOrEqual(last)
    last = count
  }
})

test('sent files show what they are, from storage after a reload, and only a composer can remove one', () => {
  const path = (ending: string) => `chat/${'a'.repeat(32)}/11111111-1111-4111-8111-111111111111.${ending}`
  const files = [
    { name: 'chart.png', mediaType: 'image/png', size: 48_000, path: path('png') },
    { name: 'guide.pdf', mediaType: 'application/pdf', size: 2_400_000, path: path('pdf') },
    { name: 'talk.mp3', mediaType: 'audio/mpeg', size: 9_000_000, path: path('mp3'), preview: 'blob:here' },
    // Sent before files were kept, so there is nothing to open.
    { name: 'old.png', mediaType: 'image/png' },
  ] as const
  const sent = renderToStaticMarkup(<SentFiles files={files.slice(0, 2)} />)
  expect(sent.match(/<img/g)).toHaveLength(1)
  expect(sent).toContain(`<img src="/api/files?path=${encodeURIComponent(path('png'))}"`)
  expect(sent).toContain('PDF · 2.4 MB')
  expect(labels(sent)).toEqual(['Attached files', 'Open chart.png', 'Open guide.pdf'])
  expect(labels(renderToStaticMarkup(<SentFiles files={[files[2]]} />))).toEqual(['Attached files', 'Play talk.mp3'])
  // The page's own copy is shown, but a link never opens it: as a page of ours it could run a script.
  const fresh = renderToStaticMarkup(<SentFiles files={[{ ...files[0], preview: 'blob:here' }]} />)
  expect(fresh).toContain('<img src="blob:here"')
  expect(fresh).toContain(`<a href="/api/files?path=${encodeURIComponent(path('png'))}"`)
  const old = renderToStaticMarkup(<SentFiles files={[files[3]]} />)
  expect(old).toContain('old.png')
  expect(labels(old)).toEqual(['Attached files'])
  // Before the row is measured it holds what a phone fits, and the rest is counted.
  expect(labels(renderToStaticMarkup(<SentFiles files={files} />))).toEqual(['Attached files', 'Open chart.png', 'Open guide.pdf', '+2, show all 4 files'])
  const drafts = [{ key: 1, file: files[0] }, { key: 2, file: files[1], progress: 0.42 }]
  const tray = renderToStaticMarkup(<AttachmentTray drafts={drafts} onRemove={() => {}} />)
  expect(labels(tray)).toEqual(['Attached files', 'Open chart.png', 'Remove chart.png', 'Uploading guide.pdf', 'Cancel upload of guide.pdf'])
  expect(tray).toContain('Uploading 42%')
  expect(renderToStaticMarkup(<AttachmentTray drafts={[]} onRemove={() => {}} />)).toBe('')
})
