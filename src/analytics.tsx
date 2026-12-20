import { useState } from 'react'
import { Button } from '@ui-sdk/react/button'

import type { AnalyticsChart } from './contracts'

// One colour per group, always in this order, so a group keeps its colour whatever else is shown.
// Checked together on the panel for colour-blind separation and contrast. Text never wears them.
const COHORT = ['bg-cohort-1', 'bg-cohort-2', 'bg-cohort-3']

// A count as a share of its own group. The group's total can be more than the counts on show, because
// only the leading categories are listed, so the share is never worked out from the bars drawn.
export const shareOf = (count: number, total: number) => (total > 0 && count > 0 ? Math.min(1, count / total) : 0)
const percent = (share: number) => `${Number((share * 100).toFixed(1))}%`
const whole = (n: number) => n.toLocaleString('en')
const people = (n: number) => `${whole(n)} ${n === 1 ? 'person' : 'people'}`

// The same figures everywhere: the percentage, then the exact count in brackets, as in 24.4% (309).
function Figures({ share, count, className = '' }: { share: number; count: number; className?: string }) {
  return (
    <span aria-hidden="true" className={`text-xs/4 whitespace-nowrap tabular-nums ${className}`}>
      <span className="font-semibold">{percent(share)}</span> <span className="text-haze">({whole(count)})</span>
    </span>
  )
}

type Group = AnalyticsChart['series'][number] & { shares: number[] }
const said = (group: Group, i: number) => `${group.label}: ${whole(group.counts[i] ?? 0)} of ${people(group.total)}, ${percent(group.shares[i])}`

// Slices of one group step from near white down to deep blue, largest first as the server sends
// them. The people left out of the categories on show are one quiet grey slice.
const tone = (i: number, n: number) => `color-mix(in oklab, var(--color-ice) ${n > 1 ? 100 - (i * 88) / (n - 1) : 55}%, var(--color-royal))`
const OTHER = 'rgb(124 144 186 / 0.4)'

// Shares of one whole. The ring starts at the top and runs clockwise in the order of the rows beside
// it. Its centre holds what every share is out of. Whoever the categories leave out is drawn as Other,
// so the ring is always the whole group and a slice is never bigger than its share.
function Donut({ title, labels, group }: { title: string; labels: string[]; group: Group }) {
  const rest = Math.max(0, group.total - labels.reduce((sum, _, i) => sum + (group.counts[i] ?? 0), 0))
  const rows = [...labels.map((label, i) => ({ label, count: group.counts[i] ?? 0, share: group.shares[i], color: tone(i, labels.length) })), ...(rest ? [{ label: 'Other', count: rest, share: shareOf(rest, group.total), color: OTHER }] : [])]
  let at = 0
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
      <div className="relative mx-auto size-40 shrink-0 @[520px]:mx-0">
        <svg viewBox="0 0 100 100" aria-hidden="true" className="size-full -rotate-90">
          <circle cx="50" cy="50" r="41" fill="none" strokeWidth="13" className="stroke-sky/8" />
          {rows.map((row, i) => {
            const from = at
            at += row.share * 100
            // A hair of room between slices, unless the slice is too thin to spare it.
            const length = row.share * 100 - (row.share * 100 > 1.6 && rows.length > 1 ? 0.8 : 0)
            return length > 0 && <circle key={i} cx="50" cy="50" r="41" fill="none" strokeWidth="13" pathLength="100" strokeDasharray={`${length} ${100 - length}`} strokeDashoffset={-from} style={{ stroke: row.color }} />
          })}
        </svg>
        <span aria-hidden="true" className="absolute inset-0 grid place-content-center justify-items-center">
          <span className="text-[1.375rem]/7 font-bold tracking-[-0.02em] tabular-nums">{whole(group.total)}</span>
          <span className="type-small text-haze">{group.total === 1 ? 'person' : 'people'}</span>
        </span>
      </div>
      <div role="table" aria-label={title} className="grid min-w-[11rem] flex-1 gap-0.5">
        <div role="row" className="sr-only">
          <span role="columnheader">Category</span>
          <span role="columnheader">
            {group.label}, of {people(group.total)}
          </span>
        </div>
        {rows.map((row, i) => (
          <div key={i} role="row" className="-mx-2 grid min-h-8 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 rounded-xl px-2 py-1 transition-colors duration-150 hover:bg-sky/6">
            <i aria-hidden="true" style={{ background: row.color }} className="size-2.5 rounded-[3px]" />
            <span role="rowheader" className="font-mono text-[13.5px]/5 font-medium tracking-[-0.02em] [overflow-wrap:anywhere]">
              {row.label}
            </span>
            <span role="cell">
              <Figures share={row.share} count={row.count} />
              <span className="sr-only">
                {group.label}: {whole(row.count)} of {people(group.total)}, {percent(row.share)}
              </span>
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

// A few short categories side by side. Every column stands on one line, the tallest fills the height
// and the rest keep their proportion to it. Its figures sit on top and its name underneath.
function Columns({ title, labels, group, peak }: { title: string; labels: string[]; group: Group; peak: number }) {
  return (
    <div role="table" aria-label={title} className="grid max-w-[34rem] auto-cols-fr grid-flow-col gap-x-2">
      {labels.map((label, i) => (
        <div key={i} role="row" className="grid min-w-0 grid-rows-[auto_minmax(8.5rem,1fr)_auto] justify-items-center gap-y-1.5 rounded-xl px-0.5 pt-1.5 pb-1 transition-colors duration-150 hover:bg-sky/6">
          <span role="cell" className="grid justify-items-center">
            <Figures share={group.shares[i]} count={group.counts[i] ?? 0} className="grid justify-items-center" />
            <span className="sr-only">{said(group, i)}</span>
          </span>
          <span aria-hidden="true" className="flex w-full items-end justify-center border-b border-sky/25">
            {/* Nobody counted is no column at all, only its figures. */}
            {group.shares[i] > 0 && <i style={{ height: `${(group.shares[i] / peak) * 100}%` }} className={`w-full max-w-10 rounded-t-[4px] ${COHORT[0]}`} />}
          </span>
          <span role="rowheader" className="max-w-full text-center font-mono text-[13.5px]/5 font-medium tracking-[-0.02em] [overflow-wrap:anywhere]">
            {label}
          </span>
        </div>
      ))}
    </div>
  )
}

// A count of people across categories, for one to three groups: the leading full types, the Animal
// stacks, NF against SF. It sits straight in the reply, with no panel around it. One group can be a
// ring of shares of the whole, or columns when its names are short. Long names, a ranking or several
// groups are rows of thin bars, each bar its group's share of its own people, so groups of very
// different sizes compare fairly on one scale. The longest bar or column fills its room. Figures are
// always the percentage with the exact count in brackets, and the key gives each group's size.
// Nobody counted draws no bar. Pressing a group in the key brings it forward. Every form is laid out
// as a table, so it reads as one without the drawing.
// The overview labels the population once for the whole page. In a chat, keep it with the figure.
export function Analytics({ chart, overview = false }: { chart: AnalyticsChart; overview?: boolean }) {
  const labels = chart.labels.slice(0, 12)
  const series: Group[] = chart.series.slice(0, 3).map((group) => ({ ...group, shares: labels.map((_, i) => shareOf(group.counts[i] ?? 0, group.total)) }))
  // The group brought forward from the key, if any.
  const [only, setOnly] = useState<number | null>(null)
  if (!labels.length || !series.length) return null
  const peak = Math.max(...series.flatMap((group) => group.shares)) || 1
  const several = series.length > 1
  // Several groups, many names or long names always read best as rows.
  const graph = several ? 'bars' : chart.graph === 'columns' && (labels.length > 8 || labels.some((label) => label.length > 9)) ? 'bars' : (chart.graph ?? 'bars')
  // A ranking that starts further down keeps its real places: 11, 12, 13.
  const first = (chart.offset ?? 0) + 1
  return (
    <figure className={`surface-panel @container grid min-w-0 gap-4 rounded-[15px] p-4 @[25rem]:p-5 ${overview ? 'h-full grid-rows-[auto_1fr]' : ''}`}>
      <figcaption className="grid gap-2.5">
        <span className="type-h3 text-balance">{chart.title}</span>
        {several ? (
          <span role="group" aria-label="Groups" className="flex flex-wrap gap-1.5">
            {series.map((group, n) => (
              <Button
                key={n}
                aria-pressed={only === n}
                onClick={() => setOnly(only === n ? null : n)}
                className={`inline-flex min-h-9 max-w-full items-center gap-2 rounded-full px-3 text-left text-[13px]/5 inset-ring transition-[background-color,box-shadow,opacity] duration-150 ${only === n ? 'bg-sky/18 inset-ring-sky/45' : 'bg-sky/6 inset-ring-sky/14 hover:bg-sky/12'} ${only !== null && only !== n ? 'opacity-55' : ''}`}
              >
                <i aria-hidden="true" className={`size-2.5 shrink-0 rounded-[3px] ${COHORT[n]}`} />
                <span className="font-semibold [overflow-wrap:anywhere]">{group.label}</span>
                <span className="whitespace-nowrap text-haze tabular-nums">{people(group.total)}</span>
              </Button>
            ))}
          </span>
        ) : (
          !overview && <span className="type-small text-haze tabular-nums">
            {series[0].label}, {people(series[0].total)}
          </span>
        )}
      </figcaption>
      {graph === 'donut' && <Donut title={chart.title} labels={labels} group={series[0]} />}
      {graph === 'columns' && <Columns title={chart.title} labels={labels} group={series[0]} peak={peak} />}
      {graph === 'bars' && <div role="table" aria-label={chart.title} className="grid gap-3.5 @[520px]:gap-2.5">
        <div role="row" className="sr-only">
          <span role="columnheader">Category</span>
          {series.map((group, n) => (
            <span key={n} role="columnheader">
              {group.label}, of {people(group.total)}
            </span>
          ))}
        </div>
        {labels.map((label, i) => (
          <div key={i} role="row" className="-mx-2 grid items-center gap-x-4 gap-y-1.5 rounded-xl px-2 py-1 transition-colors duration-150 hover:bg-sky/6 @[520px]:grid-cols-[minmax(0,10.5rem)_minmax(0,1fr)]">
            <span role="rowheader" className="flex min-w-0 items-baseline gap-2 font-mono text-[13.5px]/5 font-medium tracking-[-0.02em]">
              {chart.ranked && (
                <span aria-hidden="true" style={{ minWidth: `${String(first + labels.length - 1).length}ch` }} className="shrink-0 text-right text-[12px] text-haze tabular-nums">
                  {chart.ranks?.[i] ?? first + i}
                </span>
              )}
              <span className="[overflow-wrap:anywhere]">{label}</span>
            </span>
            {/* The bars share one scale. The room on the right is where each one's figures sit. */}
            <span className="grid min-w-0 gap-[3px] border-l border-sky/25 py-0.5 pr-[6.5rem]">
              {series.map((group, n) => (
                <span key={n} role="cell" className={`flex items-center gap-2 transition-opacity duration-150 ${only !== null && only !== n ? 'opacity-25' : ''}`}>
                  {/* Nobody counted is no bar at all, only its figures. */}
                  {group.shares[i] > 0 && <i aria-hidden="true" style={{ width: `${(group.shares[i] / peak) * 100}%` }} className={`h-2.5 shrink-0 rounded-r-[4px] ${COHORT[n]}`} />}
                  <Figures share={group.shares[i]} count={group.counts[i] ?? 0} className="-mr-[6.5rem]" />
                  <span className="sr-only">{said(group, i)}</span>
                </span>
              ))}
            </span>
          </div>
        ))}
      </div>}
    </figure>
  )
}
