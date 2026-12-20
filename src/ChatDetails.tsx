import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/react/collapsible'

import type { EntryContext } from './entry'
import { describeOrigin, type Origin } from './origin'
import { Icon } from './ui'

const LINE = 'type-small flex min-w-0 max-w-full items-center gap-2 text-haze'
const SWAP = 'truncate transition-[opacity,translate] duration-200 ease-strong starting:translate-y-1 starting:opacity-0'

// What a reply is doing, above its words. While it works this is the step it is on, or a plain
// "Thinking" before the first one. Every line is a step the reply reported: nothing here is made up.
// With more than one step the line opens into all of them, and once the reply is done it folds to a count.
export function Activity({ steps, busy }: { steps: string[]; busy: boolean }) {
  if (!steps.length && !busy) return null
  const latest = steps[steps.length - 1] ?? 'Thinking'
  const label = busy || steps.length === 1 ? latest : `${steps.length} steps`
  const line = (
    <>
      {busy && <i className="size-1.5 shrink-0 animate-pulse rounded-full bg-sky" />}
      <span key={label} className={SWAP}>
        {label}
      </span>
    </>
  )
  return (
    <div className="grid min-w-0 justify-items-start">
      {/* Always here while the reply works, so each new step is read out. The line below is for the eye. */}
      <span role="status" className="sr-only">
        {busy ? latest : ''}
      </span>
      {steps.length < 2 ? (
        <p aria-hidden={busy} className={`${LINE} h-7`}>
          {line}
        </p>
      ) : (
        <Collapsible className="grid min-w-0 max-w-full justify-items-start">
          <CollapsibleTrigger className={`${LINE} group relative h-7 rounded-md text-left transition-colors duration-150 after:absolute after:-inset-x-2 after:-inset-y-2 hover:text-mist data-open:text-mist`}>
            {line}
            <span className="sr-only">, {busy ? `step ${steps.length}` : 'show them'}</span>
            <Icon name="chevron" className="size-4 transition-transform duration-240 ease-strong group-data-open:rotate-180" />
          </CollapsibleTrigger>
          <CollapsiblePanel className="h-(--collapsible-panel-height) overflow-clip transition-[height,opacity] duration-240 ease-strong data-ending-style:h-0 data-ending-style:opacity-0 data-starting-style:h-0 data-starting-style:opacity-0">
            <ol className="type-small ml-[2.5px] grid gap-1.5 border-l border-sky/15 py-1 pl-3.5 text-haze">
              {steps.map((step, n) => (
                <li key={`${n}:${step}`} className={`text-pretty ${busy && n === steps.length - 1 ? 'text-mist' : ''}`}>
                  {step}
                </li>
              ))}
            </ol>
          </CollapsiblePanel>
        </Collapsible>
      )}
    </div>
  )
}

// A small label over the first question of a chat, saying what the asker had in front of them.
export function WorkspaceAttachment({ entry }: { entry: EntryContext }) {
  return <OriginLabel origin={describeOrigin(entry)} />
}

export function OriginLabel({ origin }: { origin: Origin }) {
  const { place, detail, code } = origin
  return (
    <p className="type-small mb-1.5 flex max-w-full min-w-0 items-baseline gap-1.5 justify-self-end text-haze">
      <span className="sr-only">Asked from</span>
      <span className="shrink-0 font-semibold text-mist">{place}</span>
      {detail && (
        <>
          <span aria-hidden="true">·</span>
          <span className={`truncate ${code ? 'font-mono tracking-[-0.02em]' : ''}`}>{detail}</span>
        </>
      )}
    </p>
  )
}
