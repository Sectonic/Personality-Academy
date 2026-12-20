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

// A count of people across categories, for one to three groups: the leading full types, the Animal
// stacks, NF against SF. Each category is a row and each group a thin bar in it, drawn as that group's
// share of its own people, so groups of very different sizes can be compared fairly on one scale. The
// longest bar on the chart fills the width. Each bar ends in its percentage with the exact count in
// brackets, as in 24.4% (309), and the key gives each group's size. Nobody counted draws no bar. Pressing a group in the key brings it forward.
// It is laid out as a table, so it reads as one without the bars.
export function Analytics({ chart }: { chart: AnalyticsChart }) {
  const labels = chart.labels.slice(0, 12)
  const series = chart.series.slice(0, 3).map((group) => ({ ...group, shares: labels.map((_, i) => shareOf(group.counts[i] ?? 0, group.total)) }))
  // The group brought forward from the key, if any.
  const [only, setOnly] = useState<number | null>(null)
  if (!labels.length || !series.length) return null
  const peak = Math.max(...series.flatMap((group) => group.shares)) || 1
  const several = series.length > 1
  return (
    <figure className="surface-panel @container grid gap-4 rounded-3xl p-[18px] md:rounded-[28px] md:p-6">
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
          <span className="type-small text-haze tabular-nums">
            {series[0].label}, {people(series[0].total)}
          </span>
        )}
      </figcaption>
      <div role="table" aria-label={chart.title} className="grid gap-3.5 @[520px]:gap-2.5">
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
                <span aria-hidden="true" className="w-4 shrink-0 text-right text-[12px] text-haze tabular-nums">
                  {i + 1}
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
                  <span aria-hidden="true" className="-mr-[6.5rem] text-xs/4 whitespace-nowrap tabular-nums">
                    <span className="font-semibold">{percent(group.shares[i])}</span> <span className="text-haze">({whole(group.counts[i] ?? 0)})</span>
                  </span>
                  <span className="sr-only">
                    {group.label}: {whole(group.counts[i] ?? 0)} of {people(group.total)}, {percent(group.shares[i])}
                  </span>
                </span>
              ))}
            </span>
          </div>
        ))}
      </div>
    </figure>
  )
}
