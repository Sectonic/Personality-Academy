import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { ChartWorkspace } from './ChartWorkspace'
import { AnimalStack, SocialMark, Spectra, Spectrum, TypeCard, TypeChart, TypeId, TypingExercise } from './diagrams'
import { TYPES } from './coins'
import { EXAMPLE, PEOPLE, chartOf, codeOf, modalityOf, stackOf } from './ops'
import { Ground } from './modality'
import { StarterPills } from './starters'
import { PeopleGallery } from './people'
import { Types } from './agent'
import { fromFeatured } from './profile'

// Which modality's lines are drawn, in order.
const grounds = (html: string) => [...html.matchAll(/data-mod="(\w)"/g)].map((m) => m[1])
const texts = (html: string) => [...html.matchAll(/<text[^>]*>(.*?)<\/text>/g)].map((m) => m[1].replace(/<[^>]+>/g, ''))
const axes = (html: string) => [...html.matchAll(/<line x1="([-\d.]+)" y1="([-\d.]+)" x2="([-\d.]+)" y2="([-\d.]+)"/g)].map((m) => Math.hypot(+m[3] - +m[1], +m[4] - +m[2]))
const coins = (html: string) => [...html.matchAll(/<g class="fn-hue-([tnsf]) [^"]*"><circle[^>]*r="(\d+)" fill="url\(#[^)]*?(-dim)?\)"[^>]*class="([^"]*)"/g)].map((m) => `${m[1]}${m[2]}${m[3] ? ' dark' : ' lit'}${m[4].includes('stroke-white') ? ', white ring' : m[4].includes('stroke-(--hue)') ? ', own-colour contour' : ''}`)

test('the chart names its functions, Animals and double activation in full, and marks each arc with one letter', () => {
  const html = renderToStaticMarkup(<TypeChart type={EXAMPLE} />)
  expect(html).toContain('aria-label="OPS type chart for MF Ti/Ne CP/S(B). Functions by size: m Ti, f Ne, m Si, f Fe. Animals in order: Consume, Play, Sleep, Blast last. Double activated: Ti and Ne."')
  expect(texts(html)).toEqual(['C', 'P', '(B)', 'S', 'mTi', '2x', 'fNe', '2x', 'fFe', 'mSi'])
})

test('the first-to-last axis is much longer than the axis between the middle two', () => {
  const [long, short] = axes(renderToStaticMarkup(<TypeChart type={EXAMPLE} />))
  expect(long / short).toBeGreaterThan(1.4)
})

test('Saviors are lit discs with a white ring, Demons are dark glass with a contour in their colour, sized by place', () => {
  expect(coins(renderToStaticMarkup(<TypeChart type={PEOPLE['keanu-reeves']} />))).toEqual(['t86 lit, white ring', 's54 lit, white ring', 'f31 dark, own-colour contour', 'n44 dark, own-colour contour'])
  expect(renderToStaticMarkup(<TypeChart type={EXAMPLE} />)).not.toContain('fill-night')
})

test('the last Animal is always the red dotted arc with its letter in brackets, wherever it sits', () => {
  for (const id of ['ryan-gosling', 'will-smith', 'kristen-stewart', 'keanu-reeves'] as const) {
    const html = renderToStaticMarkup(<TypeChart type={PEOPLE[id]} />)
    const arcs = [...html.matchAll(/<path d="[^"]* A[^>]*>/g)].map((m) => `${m[0].includes('stroke-last') ? 'red' : 'light'}${m[0].includes('stroke-dasharray') ? ' dotted' : ''}`)
    expect(arcs.sort()).toEqual(['light', 'light', 'light', 'red dotted'])
    const last = PEOPLE[id].order[3]
    expect(html).toMatch(new RegExp(`class="fill-last[^"]*">\\(${last}\\)</text>`))
  }
})

test('a type with no Social Type shows its code alone, and still draws its diagram', () => {
  const bare = { ...PEOPLE['keanu-reeves'], social: null }
  const id = renderToStaticMarkup(<TypeId type={bare} />)
  expect(id).toContain('FF Ti/Se CS/P(B)')
  expect(id).not.toContain('Social Type')
  const card = renderToStaticMarkup(<TypeCard type={bare} />)
  expect(card).toContain('OPS type chart for FF Ti/Se CS/P(B)')
  expect(card).not.toContain('Social Type')
})

test('the type identifier is one unit: the code, then the Social Type', () => {
  const html = renderToStaticMarkup(<TypeId type={PEOPLE['keanu-reeves']} />)
  expect(html.indexOf('FF Ti/Se CS/P(B)')).toBeGreaterThan(-1)
  expect(html.indexOf('FF Ti/Se CS/P(B)')).toBeLessThan(html.indexOf('Social Type 4 of 4'))
})

test('the 2x mark goes on the two functions outside the last Animal', () => {
  const marked = (id: keyof typeof PEOPLE) => renderToStaticMarkup(<TypeChart type={PEOPLE[id]} />).match(/Double activated: ([^."]*)/)![1]
  expect(marked('ryan-gosling')).toBe('Fi and Si')
  expect(marked('will-smith')).toBe('Fe and Se')
  expect(marked('kristen-stewart')).toBe('Se and Fi')
  expect(marked('keanu-reeves')).toBe('Ti and Se')
})

test('the social mark lights only its own level, in that level colour, with the number beside it', () => {
  for (const level of [1, 2, 3, 4] as const) {
    const html = renderToStaticMarkup(<SocialMark level={level} />)
    expect(html).toContain(`aria-label="Social Type ${level} of 4"`)
    expect(html).toContain(`text-social-${level}`)
    const lit = [...html.matchAll(/<polygon[^>]*class="([^"]*)"/g)].map((m) => m[1].includes('fill-current'))
    expect(lit).toEqual([1, 2, 3, 4].map((n) => n === level))
    expect(html).toContain(`>${level}</span>`)
  }
})

test('stacks read top to bottom with full names, the last in brackets and its opposite marked 2x', () => {
  const rows = (html: string) => [...html.matchAll(/<li[^>]*>(.*?)<\/li>/g)].map((m) => m[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
  expect(rows(renderToStaticMarkup(<AnimalStack order="CPSB" />))).toEqual(['1 Consume 2x', '2 Play', '3 Sleep', '4 (Blast)'])
  expect(rows(renderToStaticMarkup(<AnimalStack order="CPSB" type={EXAMPLE} />))).toEqual(['1 Consume 2x FM Ne Ti', '2 Play FF Ne Fe', '3 Sleep MM Si Ti', '4 (Blast) MF Si Fe'])
  // In a row, a Savior is a filled coin and a Demon an outlined one.
  const kinds = [...renderToStaticMarkup(<AnimalStack order="CPSB" type={EXAMPLE} />).matchAll(/(fn-coin(?:-dim)?)"><svg.*?<\/svg>(\w\w)</g)].map((m) => `${m[2]} ${m[1] === 'fn-coin' ? 'filled' : 'outlined'}`)
  expect(kinds).toEqual(['Ne filled', 'Ti filled', 'Ne filled', 'Fe outlined', 'Si outlined', 'Ti filled', 'Si outlined', 'Fe outlined'])
})

test('every coin of every type stands on the ground of its modality, in the diagram and in the stack', () => {
  for (const type of TYPES) {
    const mods = (fns: readonly (typeof type.saviors)[number][]) => fns.map((fn) => modalityOf(fn, type.mod).toLowerCase())
    const code = codeOf(type)
    expect([code, ...grounds(renderToStaticMarkup(<TypeChart type={type} />))]).toEqual([code, ...mods(chartOf(type).corners)])
    expect([code, ...grounds(renderToStaticMarkup(<AnimalStack order={type.order} type={type} />))]).toEqual([code, ...mods(stackOf(type).flatMap((row) => [row.observer, row.decider]))])
  }
  // An order alone has no functions, so it has nothing to say about modality.
  expect(grounds(renderToStaticMarkup(<AnimalStack order="CPSB" />))).toEqual([])
})

test('the lines ease off behind the label, which has no glow or outline of its own', () => {
  for (const mod of ['M', 'F'] as const) {
    const [middle, edge] = [...renderToStaticMarkup(<Ground mod={mod} />).matchAll(/<stop [^>]*>/g)].map((m) => Number(/stop-opacity="([^"]*)"/.exec(m[0])?.[1] ?? 1))
    expect(middle).toBeLessThan(edge / 2)
  }
  expect(renderToStaticMarkup(<TypeCard type={EXAMPLE} />)).not.toMatch(/text-shadow|paint-order|mod-label|chart-label/)
})

test('Masculine is drawn in straight lines only and Feminine in curves', () => {
  const art = (mod: 'M' | 'F') => /<path d="([^"]*)"/.exec(renderToStaticMarkup(<Ground mod={mod} />))![1]
  expect(art('M')).toMatch(/^[MV\d\s.-]+$/)
  expect(art('F')).toMatch(/q.*t/)
})

test('diagrams and coins use only colours a browser without color-mix() can paint', async () => {
  const css = await Bun.file(new URL('./styles.css', import.meta.url)).text()
  const utility = (name: string) => css.match(new RegExp(`@utility ${name} \\{([^}]*)\\}`))![1]
  const chart = renderToStaticMarkup(<TypeChart type={EXAMPLE} />)
  const forming = renderToStaticMarkup(<ChartWorkspace initial={{ lead: 'Decider', deciding: 'Di', observing: 'Oe', judgment: 'Thinking', perception: 'Intuition' }} />)
  const coin = ['fn-coin', 'fn-coin-dim', 'mod-lit', 'mod-dim'].map(utility).join('')
  for (const part of [chart, forming, coin]) expect(part).not.toMatch(/color-mix|\(--hue\)\/\d/)
  // Every tone they read is set for all four functions.
  const tones = new Set((chart + forming + coin).match(/--hue[\w-]*/g))
  for (const letter of 'tnsf') for (const tone of tones) expect(utility(`fn-hue-${letter}`)).toContain(`${tone}: `)
})

test('the type card is a picture with its identifier attached to the diagram: no buttons and no captions', () => {
  const card = renderToStaticMarkup(<TypeCard type={EXAMPLE} />)
  expect(card).not.toMatch(/<button|aria-pressed|Pick an Animal|>Social Type</)
  expect(card).toMatch(/<figure[^>]*><figcaption[^>]*><span class="[^"]*rounded-full[^"]*">.*MF Ti\/Ne CP\/S\(B\).*Social Type 3 of 4.*<\/figcaption><svg/)
  expect(card).toContain('fn-coin-dim')
})

test('the spectrum, comparison and typing case render on the server with named controls and no caption clutter', () => {
  const spectrum = renderToStaticMarkup(<Spectrum />)
  expect(spectrum.match(/role="radio"/g)).toHaveLength(16)
  expect(spectrum).toContain('aria-label="CP/S(B), Position 8 of 16"')
  expect(spectrum).toContain('aria-label="PB/C(S), Position 16 of 16"')
  // One line: every marker shares the same vertical position, and no two share a horizontal one.
  const marks = (spectrum.match(/<button[^>]*>/g) ?? []).filter((tag) => tag.includes('role="radio"')).map((tag) => [tag] as const).map((m) => [m[0].match(/left:([\d.]+)%/)![1], m[0].match(/top-\[\d+px\]/)![0]])
  expect(new Set(marks.map((m) => m[1])).size).toBe(1)
  expect(new Set(marks.map((m) => m[0])).size).toBe(16)
  expect(spectrum).not.toContain('Positions describe')
  const compare = renderToStaticMarkup(<Types sides={[{ person: fromFeatured('kristen-stewart') }, { person: fromFeatured('will-smith') }]} />)
  expect(compare.match(/OPS type chart for/g)).toHaveLength(2)
  expect(compare).not.toContain('Both lead')
  expect([...compare.matchAll(/aria-label="([^"]*Open full type)"/g)].map((m) => m[1])).toEqual(['Kristen Stewart, FM Te/Se PC/S(B), Social Type 3. Open full type', 'Will Smith, MF Fe/Se PB/C(S), Social Type 2. Open full type'])
  const exercise = renderToStaticMarkup(<TypingExercise />)
  expect(exercise.match(/<li/g)).toHaveLength(3)
  expect(exercise).toContain('In the first clue, what is the observing side doing?')
  expect(exercise).not.toMatch(/Pick one|see why/)
  // Every step and the final read are laid out at once so the height never changes. Only the first is live.
  expect(exercise.match(/class="col-start-1 row-start-1[^"]*"/g)).toHaveLength(5)
  expect(exercise.match(/inert=""[^>]*class="col-start-1 row-start-1[^"]*\binvisible\b[^"]*"/g)).toHaveLength(4)
  // Options hold only their label and mark, so they are all the same size. The reason waits beside Next.
  expect(exercise).not.toMatch(/<button[^>]*role="radio"[^>]*>(?:(?!<\/button>).)*That is Oe\./)
  expect(exercise).toMatch(/invisible opacity-0"><p[^>]*>A new subject, taken in from scratch/)
})

test('the gallery lists every typed person with a portrait and their code, and keeps credits out of it', () => {
  const html = renderToStaticMarkup(<PeopleGallery />)
  expect([...html.matchAll(/aria-label="([^"]*Open full type)"/g)].map((m) => m[1])).toEqual([
    'Ryan Gosling, FF Fi/Si SC/B(P), Social Type 1. Open full type',
    'Will Smith, MF Fe/Se PB/C(S), Social Type 2. Open full type',
    'Kristen Stewart, FM Te/Se PC/S(B), Social Type 3. Open full type',
    'Keanu Reeves, FF Ti/Se CS/P(B), Social Type 4. Open full type',
  ])
  expect(html.match(/<img src="\/api\/people\?featured=[a-z-]+&amp;size=card"[^>]*alt="[A-Z][a-z]+ [A-Z][a-z]+"/g)).toHaveLength(4)
  expect(html).not.toMatch(/credit|class typing/i)
  expect(html.match(/Social Type \d of 4/g)).toHaveLength(4) // the mark inside each nameplate
})

test('starter portraits stay small and profiles keep their full resolution', () => {
  const html = renderToStaticMarkup(<StarterPills onPick={() => {}} />)
  for (const person of Object.values(PEOPLE)) {
    expect(html).toContain(`src="${person.photo.thumb.replace('&','&amp;')}"`)
    expect(html).not.toContain(person.photo.src)
    expect(fromFeatured(person.id).photo).toBe(person.photo.src)
  }
})

test('the Type Chart strip leaves a subject that could be anywhere unlit and unnumbered, and places a narrower one', () => {
  const pole = (bins: number[]) => ({ low: 10, high: 60, best: 200, worst: 460, total: 512, bins })
  const all = Array.from({ length: 16 }, (_, i) => i)
  const row = (bins: number[]) => [{ left: 'Introversion', right: 'Extroversion', points: [{ label: 'This chart', low: 10, high: 60, leftPole: pole(bins), rightPole: pole(bins) }] }]
  const open = renderToStaticMarkup(<Spectra rows={row(all)} strip />)
  expect(open).toContain('Extroversion')
  expect(open).not.toContain('bg-sky shadow')
  expect(open).not.toContain('Ranked')
  expect(open).not.toContain('Not placed on this trait')
  expect(open).toContain('This chart: not placed')
  expect(open).toContain('snap-x')
  // One surface for the whole row, and with no numbers the bars take their room.
  expect(open.match(/surface-panel/g)).toHaveLength(1)
  expect(open).toContain('h-[149px]')
  expect(open).toContain('h-0 opacity-0')
  const narrowed = renderToStaticMarkup(<Spectra rows={row([2, 3, 9])} strip />)
  expect(narrowed.match(/bg-sky shadow/g)).toHaveLength(3)
  expect(narrowed).toContain('10%–60%')
  expect(narrowed).toContain('h-[85px]')
  expect(narrowed).not.toContain('h-[149px]')
  // Everywhere else the same full range is still drawn and wrapped as before.
  const chat = renderToStaticMarkup(<Spectra rows={row(all)} />)
  expect(chat.match(/bg-sky shadow/g)).toHaveLength(16)
  expect(chat).toContain('Ranked')
  expect(chat).toContain('flex flex-wrap gap-3')
  expect(chat).toContain('w-[calc(50%-6px)] grid-cols-1 content-start justify-items-center rounded-[15px] px-2.5 pt-1 text-center @[386px]:w-[187px]')
})
