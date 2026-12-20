import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { filtersOf } from './agent'
import { Analytics, shareOf } from './analytics'

const text = (html: string) => html.replace(/<!-- -->/g, '')
const widths = (html: string) => [...html.matchAll(/style="width:([\d.]+)%"/g)].map((m) => Number(Number(m[1]).toFixed(2)))

test('a share is a count out of its own group, never out of the bars on show', () => {
  expect(shareOf(128, 322)).toBeCloseTo(0.3975)
  expect(shareOf(0, 322)).toBe(0)
  expect(shareOf(5, 0)).toBe(0)
  expect(shareOf(400, 322)).toBe(1)
})

test('one group: ranked rows, each bar ending in its percentage and exact count, with the size of the group stated', () => {
  const html = text(renderToStaticMarkup(<Analytics chart={{ title: 'Most common full types', dimension: 'Type', ranked: true, labels: ['FF Ti/Se CS/P(B)', 'MF Fe/Se PB/C(S)', 'FM Te/Se PC/S(B)'], series: [{ label: 'All profiles', total: 1268, counts: [40, 20, 10] }] }} />))
  expect(html).toContain('Most common full types')
  expect(html).toContain('All profiles, 1,268 people')
  // The total is everyone, not the 70 shown: 40 of 1,268 is 3.2%, not 57%.
  expect(html).toMatch(/>3\.2%<\/span> <span[^>]*>\(40\)</)
  expect(html).toContain('All profiles: 40 of 1,268 people, 3.2%')
  // The longest bar fills the width and the rest keep their proportion to it.
  expect(widths(html)).toEqual([100, 50, 25])
  // Ranked rows are numbered. One group needs no key to choose from.
  expect(html).toMatch(/aria-hidden="true"[^>]*>1<\/span><span[^>]*>FF Ti\/Se CS\/P\(B\)/)
  expect(html).not.toContain('aria-pressed')
  // It is a table to a screen reader, and one panel with nothing nested in it.
  expect(html).toContain('role="table"')
  expect(html.match(/role="row"/g)).toHaveLength(4)
  expect(html.match(/surface-panel/g)).toHaveLength(1)
})

test('several groups of different sizes are compared by share on one scale, each with its own colour and size', () => {
  const html = text(
    renderToStaticMarkup(
      <Analytics
        chart={{
          title: 'First Animal, NF against SF',
          dimension: 'First Animal',
          ranked: false,
          labels: ['Sleep', 'Consume', 'Blast', 'Play'],
          series: [
            { label: 'NF', total: 200, counts: [100, 50, 30, 20] },
            { label: 'SF', total: 1000, counts: [100, 400, 250, 250] },
          ],
        }}
      />,
    ),
  )
  // Both have 100 people who lead with Sleep. That is half of NF and a tenth of SF, and the bars say so.
  expect(html).toContain('NF: 100 of 200 people, 50%')
  expect(html).toContain('SF: 100 of 1,000 people, 10%')
  expect(widths(html).slice(0, 2)).toEqual([100, 20])
  expect(html.match(/bg-cohort-1/g)).toHaveLength(5)
  expect(html.match(/bg-cohort-2/g)).toHaveLength(5)
  // The key names each group with its size, and can bring one forward.
  expect(html.match(/aria-pressed="false"/g)).toHaveLength(2)
  expect(html).toContain('200 people')
  expect(html).toContain('1,000 people')
  // In its natural order, the rows are not numbered.
  expect(html).not.toMatch(/>1<\/span><span[^>]*>Sleep/)
})

test('it never draws more than twelve categories or three groups, and survives missing numbers', () => {
  const html = text(renderToStaticMarkup(<Analytics chart={{ title: 'Many', dimension: 'Thing', ranked: true, labels: Array.from({ length: 15 }, (_, i) => `Label ${i + 1}`), series: Array.from({ length: 5 }, (_, n) => ({ label: `Group ${n + 1}`, total: 10, counts: [1, 2] })) }} />))
  expect(html.match(/role="rowheader"/g)).toHaveLength(12)
  expect(html).not.toContain('Label 13')
  expect(html).not.toContain('Group 4')
  expect(html).not.toMatch(/NaN|undefined/)
  expect(renderToStaticMarkup(<Analytics chart={{ title: 'Empty', dimension: 'Thing', ranked: false, labels: [], series: [] }} />)).toBe('')
  // Nobody counted draws no bar at all, only the figures. No sentence explains the chart: the figures do.
  const none = text(renderToStaticMarkup(<Analytics chart={{ title: 'None', dimension: 'firstAnimal', ranked: false, labels: ['A', 'B'], series: [{ label: 'All profiles', total: 10, counts: [0, 5] }] }} />))
  expect(none).toMatch(/>0%<\/span> <span[^>]*>\(0\)</)
  expect(widths(none)).toEqual([100])
  expect(none).not.toMatch(/<p|Each bar|firstAnimal/)
})

test('a search by family, Savior or last Animal reads in the same code-like line', () => {
  expect(filtersOf({ family: 'NF' })).toBe('NF')
  expect(filtersOf({ mod: 'FF', family: 'SF', savior: 'Ni', lastAnimal: 'B' })).toBe('FF SF Ni Savior (Blast) last')
  expect(filtersOf({ first: 'Ti', lastAnimal: 'C', social: 2 })).toBe('Ti first (Consume) last #2')
})
