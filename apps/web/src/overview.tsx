import { useEffect, useState } from 'react'
import { Button } from '@ui-sdk/react/button'

import { Analytics } from './analytics'
import type { AnalyticsChart } from './contracts'
import type { EntryContext } from './entry'

type Asked = Extract<EntryContext, { kind: 'analytics' }>

// The charts as they were last read. Kept outside the component, so coming back with the browser's
// Back button shows them at once.
let kept: AnalyticsChart[] | null = null

async function fetchCharts(): Promise<AnalyticsChart[]> {
  const response = await fetch('/api/overview', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
  if (!response.ok) throw new Error(`overview ${response.status}`)
  const { charts } = (await response.json()) as { charts?: AnalyticsChart[] }
  if (!Array.isArray(charts)) throw new Error('overview: unexpected reply')
  return charts
}

// The archive at a glance: the families as a ring beside the first Animals as columns, then the most
// common full types as a ranking. They are the same charts a reply uses, straight on the page with no
// panel around the group, each on a card like the trait cards. Looking costs nothing and asks the assistant nothing. Once the figures are here
// `onContext` is told what they are, so a question sent from the page's composer takes them along.
export function AnalyticsWorkspace({ onContext }: { onContext: (entry: EntryContext) => void }) {
  const [charts, setCharts] = useState(kept)
  const [failed, setFailed] = useState(false)
  const load = () => {
    fetchCharts().then(
      (found) => setCharts((kept = found)),
      () => setFailed(true),
    )
  }
  useEffect(() => {
    if (!kept) load()
  }, [])
  useEffect(() => {
    if (charts?.length === 3) onContext({ kind: 'analytics', charts: charts.map(({ dimension, labels, series }) => ({ dimension: dimension as Asked['charts'][number]['dimension'], labels, counts: series[0].counts, total: series[0].total })) })
  }, [charts, onContext])

  // Cards with the gap the trait cards keep: two side by side with room, the rest across the full
  // width under them, all on the same two edges.
  // The width asked about is that of the place under the composer, which chat.tsx makes a container.
  const GRID = 'mx-auto grid max-w-[880px] gap-3 @[680px]:grid-cols-2 [&>*:nth-child(n+3)]:col-span-full'
  if (failed)
    return (
      <p role="status" className="mx-auto flex max-w-[720px] flex-wrap items-center gap-x-2 rounded-[20px] bg-sky/8 px-4 py-3 text-mist inset-ring inset-ring-sky/20">
        These did not load.
        <Button onClick={() => { setFailed(false); load() }} className="min-h-11 rounded-full px-3 text-sm/5 font-semibold text-sky transition-colors duration-150 hover:text-ice">
          Try again
        </Button>
      </p>
    )
  if (!charts)
    return (
      // The charts are on their way. Their shape holds the room: a title, then a ring, columns or bars.
      <div role="status" aria-label="Loading figures" className={GRID}>
        {[160, 160, 150].map((height, i) => (
          <span key={i} className="surface-panel grid content-start gap-4 rounded-[15px] p-4">
            <i className="h-5 w-40 max-w-full animate-pulse rounded-full bg-sky/10" />
            <i style={{ height }} className="animate-pulse rounded-xl bg-sky/6" />
          </span>
        ))}
      </div>
    )
  return (
    <section aria-label="Figures from the archive" className={GRID}>
      {charts.map((chart) => (
        <Analytics key={chart.dimension} chart={chart} overview />
      ))}
    </section>
  )
}
