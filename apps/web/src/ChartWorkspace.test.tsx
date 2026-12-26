import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { ChartWorkspace, StackSketch } from './ChartWorkspace'
import { matchesOf, shapeOf } from './coins'
import { AnimalRow, AnimalStack } from './diagrams'
import { EXAMPLE } from './ops'
import type { Rank } from './ops'

test('the empty workspace is neutral: no code, no counts, no placeholders', () => {
  const html = renderToStaticMarkup(<ChartWorkspace onContext={() => {}} />)
  // Ten coins, two answers each, none chosen and none ruled out.
  expect(html.match(/type="radio"/g)).toHaveLength(20)
  expect(html).not.toContain('checked=""')
  expect(html).not.toMatch(/<input[^>]* disabled=""/)
  expect(html).not.toContain('Not possible with the other coins')
  // Everything above the trait cards, which are the shared Spectra and say their own things.
  const cut = html.indexOf('aria-label="Extroversion"')
  expect(cut).toBeGreaterThan(0)
  const upper = html.slice(0, cut)
  expect(upper).not.toContain('?')
  expect(upper).not.toContain('512')
  expect(upper).not.toContain('Any Animal')
})

const stackRows = (html: string) => [...html.matchAll(/<li.*?<\/li>/g)].map((m) => m[0])
const formed = (selection: Parameters<typeof matchesOf>[0]) => {
  const { rows } = shapeOf(matchesOf(selection))
  return rows.map((row, rank) => renderToStaticMarkup(<AnimalRow rank={rank as Rank} animal={row.animals.length === 1 ? row.animals[0] : undefined} dense detail={{ mods: row.mods, fns: row.fns }} />))
}
const say = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

test('a resolved chart draws the very rows the shared Animal stack draws', () => {
  // MF Ti/Ne CP/S(B), flipped coin by coin.
  const types = matchesOf({ lead: 'Decider', deciding: 'Di', observing: 'Oe', judgment: 'Thinking', perception: 'Intuition', energy: 'Play', dominant: 'Energy', sensory: 'Masculine', de: 'Feminine' })
  const rows = stackRows(renderToStaticMarkup(<StackSketch order="CPSB" types={types} />))
  expect(rows.map(say)).toEqual(stackRows(renderToStaticMarkup(<AnimalStack order="CPSB" type={EXAMPLE} dense />)).map(say))
  expect(rows.map(say)).toEqual(['1 Consume 2x FM Ne Ti', '2 Play FF Ne Fe', '3 Sleep MM Si Ti', '4 (Blast) MF Si Fe'])
  expect(rows[3]).toContain('border-dashed border-last/70 bg-last/7 text-last')
})

test('a place is drawn as soon as its Animal is known, with only what is known about it', () => {
  // Ti and Ne lead, so Consume is first and its two functions are Saviors. No modality is known.
  const [first, second, third, last] = formed({ lead: 'Decider', deciding: 'Di', observing: 'Oe', judgment: 'Thinking', perception: 'Intuition' })
  expect(say(first)).toBe('1 Consume Ne Ti')
  expect(first).toContain('from-sky/42')
  expect(first.match(/fn-coin"/g)).toHaveLength(2)
  for (const open of [second, third, last]) {
    expect(open).toContain('bg-sky/5')
    expect(open).not.toContain('fn-coin')
    expect(open).not.toContain('border-dashed')
  }
  expect([second, third, last].map(say)).toEqual(['2', '3', '4'])
  // Every row, known or not, is the same grid and height.
  for (const row of [first, second, third, last]) expect(row).toContain('min-h-[42px] text-[15px]/[1.375] grid-cols-[26px_minmax(0,1fr)_30px_auto]')
  expect(formed({}).join('')).not.toContain('?')
})

test('modality lines appear on the chart and its stack only once a modality is known', () => {
  const grounds = (html: string) => [...html.matchAll(/data-mod="(\w)"/g)].map((m) => m[1])
  const drawn = (selection: Parameters<typeof matchesOf>[0]) => grounds(renderToStaticMarkup(<ChartWorkspace initial={selection} />).replace(/<fieldset.*?<\/fieldset>/gs, ''))
  expect(drawn({ lead: 'Observer', perception: 'Sensory' })).toEqual([])
  expect(drawn({ lead: 'Observer', perception: 'Sensory', sensory: 'Masculine' })).toEqual(['m', 'f'])
  // On both modality switches Masculine is straight lines and Feminine wavy ones.
  const switches = renderToStaticMarkup(<ChartWorkspace initial={{}} />).match(/<fieldset.*?<\/fieldset>/gs)!.filter((html) => html.includes('modality'))
  expect(switches.map((html) => [...html.matchAll(/<path d="([^"]*)"/g)].map((m) => m[1].includes('q')))).toEqual([[false, true], [false, true]])
})

test('every unanswered switch shows a small knob resting in its middle', () => {
  const html = renderToStaticMarkup(<ChartWorkspace onContext={() => {}} />)
  expect(html.match(/style="left:calc\(50% - 9px\);top:calc\(50% - 9px\);width:18px;height:18px" class="pointer-events-none[^"]*bg-ice/g)).toHaveLength(10)
})

test('every answer starts its icon at the same inset, in a square of one size', () => {
  const html = renderToStaticMarkup(<ChartWorkspace onContext={() => {}} />)
  expect(html.match(/<label class="relative flex h-11 min-w-0 items-center gap-2 rounded-full pr-1\.5 pl-5 /g)).toHaveLength(20)
  expect(html.match(/<span class="grid size-4 shrink-0 translate-y-\[0\.5px\] place-items-center /g)).toHaveLength(20)
})
