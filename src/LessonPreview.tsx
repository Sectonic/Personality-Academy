import { useRef, useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/react/dialog'

import { chapters } from './curriculum'
import { coveredFor } from './lessons'
import { Icon, SheetHandle, button, sheet, sheetNow } from './ui'

const CARD = `${sheet} flex flex-col overflow-hidden bg-raised text-ice shadow-[0_40px_100px_rgb(0_0_0/0.6)] inset-ring inset-ring-sky/30 backdrop:bg-scrim card:fixed card:inset-0 card:m-auto card:h-fit card:max-h-[calc(100dvh-40px)] card:w-[min(440px,calc(100%-40px))] card:rounded-[28px] card:transition-[opacity,scale] card:duration-240 card:ease-strong card:motion-reduce:transition-none card:data-ending-style:scale-95 card:data-ending-style:opacity-0 card:data-starting-style:scale-95 card:data-starting-style:opacity-0 sheet:pt-3`

// What a lesson teaches and how far the learner is, before they choose to open it. Mounted only
// while a lesson is chosen: it opens at once, and tells the parent it has closed after it has left.
export function LessonPreview({ id, progress, onStart, onClose }: { id: string; progress: Record<string, number[]>; onStart: (id: string) => void; onClose: () => void }) {
  const [open, setOpen] = useState(true)
  const [asSheet] = useState(sheetNow)
  const started = useRef(false)

  const at = chapters.findIndex((chapter) => chapter.lessons.some((lesson) => lesson.id === id))
  const lesson = chapters[at]?.lessons.find((lesson) => lesson.id === id)
  if (!lesson) return null

  // A visited lesson has an entry even with nothing covered yet, so it continues instead of starting.
  const seen = progress[id] as number[] | undefined
  const done = seen ? coveredFor(id, seen) : []
  const total = lesson.objectives.length
  const complete = done.length >= total
  const status = complete ? 'Complete' : seen ? `${done.length} of ${total} covered` : 'Not started'

  return (
    <Dialog presentation={asSheet ? 'sheet' : 'dialog'} open={open} onOpenChange={(next) => !next && setOpen(false)} onOpenChangeComplete={(next) => !next && onClose()}>
      <DialogContent className={CARD}>
        <SheetHandle />
        <div className="px-[26px] pt-[26px] pr-16 group-data-[presentation=sheet]/dialog:pt-4">
          <p className="text-[12.5px]/4 font-medium text-haze">
            Chapter {at + 1} · {chapters[at].title}
          </p>
          <DialogTitle className="mt-1.5 text-[1.375rem]/7 font-semibold tracking-[-0.02em] text-balance">{lesson.title}</DialogTitle>
        </div>

        <div className="mt-5 min-h-0 overflow-y-auto overscroll-contain px-[26px] [scrollbar-width:thin]">
          <div className="flex items-baseline justify-between gap-4 text-[12.5px]/4 font-medium">
            <h3 className="text-haze">You’ll learn to</h3>
            <p className={complete ? 'text-correct' : 'text-mist'}>{status}</p>
          </div>
          <ul className="mt-3 grid gap-2.5">
            {lesson.objectives.map((objective, i) => (
              <li key={objective} className={`flex gap-3 text-[14.5px]/[22px] text-pretty ${done.includes(i) ? 'text-ice' : 'text-mist'}`}>
                <span aria-hidden="true" className={`mt-[3px] grid size-4 shrink-0 place-items-center rounded-full ${done.includes(i) ? (complete ? 'bg-correct text-abyss' : 'bg-sky text-abyss') : 'inset-ring-[1.5px] inset-ring-sky/30'}`}>
                  {done.includes(i) && <Icon name="check" className="size-3 [stroke-width:2.6]" />}
                </span>
                <span>
                  {objective}
                  {seen && <span className="sr-only">{done.includes(i) ? ' (covered)' : ' (not covered yet)'}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex justify-end p-[26px] pt-6 group-data-[presentation=sheet]/dialog:pb-[max(26px,env(safe-area-inset-bottom))]">
          <Button
            className={`${button.primary} group-data-[presentation=sheet]/dialog:w-full`}
            onClick={() => {
              if (started.current) return
              started.current = true
              onStart(id)
            }}
          >
            {complete ? 'Revisit' : seen ? 'Continue' : 'Start lesson'}
          </Button>
        </div>

        {/* Last in the page so focus opens on the action, not on Close. */}
        <DialogClose aria-label="Close" className={`${button.bare} absolute top-3 right-3 group-data-[presentation=sheet]/dialog:top-4`}>
          <Icon name="close" />
        </DialogClose>
      </DialogContent>
    </Dialog>
  )
}
