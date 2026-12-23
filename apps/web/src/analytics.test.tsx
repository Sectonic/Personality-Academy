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
  // It is a table to a screen reader, with a single surface for the chart.
  expect(html).toContain('role="table"')
  expect(html.match(/role="row"/g)).toHaveLength(4)
  expect(html.match(/surface-panel/g)).toHaveLength(1)
})

test('a ranking that starts further down numbers its rows by their real places', () => {
  const html = text(renderToStaticMarkup(<Analytics chart={{ title: 'Most common · 11–12', dimension: 'Type', ranked: true, graph: 'bars', offset: 10, labels: ['A', 'B'], series: [{ label: 'All profiles', total: 100, counts: [4, 3] }] }} />))
  expect(html).toMatch(/aria-hidden="true"[^>]*>11<\/span><span[^>]*>A</)
  expect(html).toMatch(/aria-hidden="true"[^>]*>12<\/span><span[^>]*>B</)
})

const slices = (html: string) => [...html.matchAll(/stroke-dasharray="([\d.]+) /g)].map((m) => Number(m[1]))

test('a donut is the whole group: its total at the centre and everyone left out drawn as Other', () => {
  const html = text(renderToStaticMarkup(<Analytics chart={{ title: 'Families', dimension: 'family', ranked: false, graph: 'donut', labels: ['SF', 'NF'], series: [{ label: 'All profiles', total: 1000, counts: [500, 250] }] }} />))
  expect(html).toMatch(/>1,000<\/span><span[^>]*>people</)
  // Half, a quarter, and the quarter nobody listed. Each slice gives up 0.8 as the gap beside it.
  expect(slices(html)).toEqual([49.2, 24.2, 24.2])
  expect(html).toMatch(/>25%<\/span> <span[^>]*>\(250\)</)
  expect(html).toContain('All profiles: 500 of 1,000 people, 50%')
  expect(html).toContain('>Other<')
  expect(html).toContain('All profiles: 250 of 1,000 people, 25%')
  expect(html.match(/role="row"/g)).toHaveLength(4)
  // Categories that cover everyone leave nothing over.
  const whole = text(renderToStaticMarkup(<Analytics chart={{ title: 'Lead', dimension: 'lead', ranked: false, graph: 'donut', labels: ['Observer', 'Decider'], series: [{ label: 'All profiles', total: 10, counts: [6, 4] }] }} />))
  expect(whole).not.toContain('Other')
  expect(slices(whole)).toEqual([59.2, 39.2])
})

const heights = (html: string) => [...html.matchAll(/style="height:([\d.]+)%"/g)].map((m) => Number(m[1]))

test('columns stand on one line for short names, and long names or several groups fall back to rows', () => {
  const chart = { title: 'First Animal', dimension: 'firstAnimal', ranked: false, graph: 'columns' as const, labels: ['Sleep', 'Consume', 'Blast', 'Play'], series: [{ label: 'All profiles', total: 200, counts: [100, 50, 0, 25] }] }
  const html = text(renderToStaticMarkup(<Analytics chart={chart} />))
  // The tallest fills the height. Nobody counted is no column, only its figures.
  expect(heights(html)).toEqual([100, 50, 25])
  expect(widths(html)).toEqual([])
  expect(html).toContain('All profiles: 50 of 200 people, 25%')
  expect(html).toMatch(/>0%<\/span> <span[^>]*>\(0\)</)
  expect(html.match(/role="rowheader"/g)).toHaveLength(4)
  const long = text(renderToStaticMarkup(<Analytics chart={{ ...chart, labels: ['FF Ti/Se CS/P(B)', 'B', 'C', 'D'] }} />))
  expect(heights(long)).toEqual([])
  expect(widths(long)).toEqual([100, 50, 25])
  const two = text(renderToStaticMarkup(<Analytics chart={{ ...chart, graph: 'donut', series: [chart.series[0], { label: 'NF', total: 50, counts: [10, 10, 10, 10] }] }} />))
  expect(two).not.toContain('stroke-dasharray')
  expect(widths(two).length).toBeGreaterThan(0)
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
  expect(filtersOf({ first: 'Ti', lastAnimal: 'C', social: 2 })).toBe('Ti first (Consume) last · Social Type 2')
})

test('on a page of its own a chart stands on one card and drops the line naming its lone group', () => {
  const chart = { title: 'Families', dimension: 'family', ranked: false, graph: 'donut' as const, labels: ['SF', 'NF'], series: [{ label: 'All profiles', total: 1000, counts: [500, 250] }] }
  const card = text(renderToStaticMarkup(<Analytics chart={chart} overview />))
  expect(card.match(/surface-panel/g)).toHaveLength(1)
  expect(card).not.toContain('All profiles, 1,000 people')
  // The figures and the table are the same as in a reply.
  expect(card).toContain('All profiles: 500 of 1,000 people, 50%')
  expect(text(renderToStaticMarkup(<Analytics chart={chart} />))).toContain('All profiles, 1,000 people')
})
