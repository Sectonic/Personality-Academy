import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { chapters } from './curriculum'
import { coveredFor, lessons } from './lessons'
import { Icon, button } from './ui'

type Progress = Record<string, number[]>

const ENTER = 'transition-[scale,opacity,background-color] duration-420 ease-strong motion-reduce:transition-none'
// Never taller than about half the screen, so the bar and the composer stay in view on a phone.
const PANEL = 'clamp(96px, var(--seen, 100dvh) - 350px, min(52dvh, 480px))'
// A row that opens from nothing, in the flow, so what is above it moves up instead of being covered.
const FOLD = 'grid transition-[grid-template-rows,opacity,visibility] duration-420 ease-strong motion-reduce:transition-none'

export function LessonHeader({ id, progress, onLesson, children }: { id: string; progress: Progress; onLesson: (id: string) => void; children?: ReactNode }) {
  const at = lessons.findIndex((lesson) => lesson.id === id)
  const lesson = lessons[at]
  const done = coveredFor(id, progress[id] ?? [])

  // CSS starting styles apply only when a mark appears after opening the lesson.
  const [initial, setInitial] = useState({ id, done })
  const [open, setOpen] = useState(false)
  if (initial.id !== id) {
    setInitial({ id, done })
    setOpen(false)
  }
  const panel = useId()
  const toggle = useRef<HTMLButtonElement>(null)
  if (!lesson) return null

  const chapterAt = chapters.findIndex((chapter) => chapter.lessons.includes(lesson))
  const total = lesson.objectives.length
  const complete = total > 0 && done.length === total
  const fresh = (i: number) => !initial.done.includes(i)
  const celebrate = initial.done.length < total
  const next = lessons[at + 1]

  return (
    <nav
      aria-label="Lesson"
      // How much of the screen this takes above the composer, so one opened tall still leaves it room.
      style={{ '--above': `calc(${complete ? 104 : 52}px + ${open ? PANEL : '0px'})` } as CSSProperties}
      className="w-full rounded-[28px] bg-raised inset-ring inset-ring-sky/14"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        setOpen(false)
        toggle.current?.focus()
      }}
    >
      <div id={panel} inert={!open} className={`${FOLD} ${open ? 'grid-rows-[1fr]' : 'invisible grid-rows-[0fr] opacity-0'}`}>
        <div className="min-h-0 overflow-hidden">
          <div tabIndex={0} aria-label="Lesson objectives" role="region" style={{ maxHeight: PANEL }} className="overflow-y-auto overscroll-contain focus-visible:outline-sky px-5 pt-5 pb-3 [scrollbar-width:thin]">
            <p className="text-[12.5px]/4 font-medium text-haze">
              Chapter {chapterAt + 1} · {chapters[chapterAt].title}
            </p>
            <ul className="mt-3 grid gap-2.5">
              {lesson.objectives.map((objective, i) => (
                <li key={i} className={`flex gap-3 text-[14.5px]/[22px] text-pretty ${done.includes(i) ? 'text-ice' : 'text-mist'}`}>
                  <span aria-hidden="true" className={`mt-[3px] grid size-4 shrink-0 place-items-center rounded-full ${done.includes(i) ? (complete ? 'bg-correct text-abyss' : 'bg-sky text-abyss') : 'inset-ring-[1.5px] inset-ring-sky/30'} ${ENTER}`}>
                    {done.includes(i) && <Icon name="check" className="size-3 [stroke-width:2.6]" />}
                  </span>
                  <span>
                    {objective}
                    <span className="sr-only">{done.includes(i) ? ' (covered)' : ' (not covered yet)'}</span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={panel}
        onClick={() => setOpen(!open)}
        className="group flex min-h-13 w-full items-center gap-3 rounded-[28px] pr-5 pl-4 text-left -outline-offset-2"
      >
        <Icon name="chevron" className={`size-5 shrink-0 text-sky transition-[rotate,color] duration-240 ease-strong group-hover:text-ice motion-reduce:transition-none ${open ? '' : 'rotate-180'}`} />
        <span className="min-w-0 flex-1 truncate text-[16px]/6 font-bold text-ice">{lesson.title}</span>
        <span className="sr-only">{open ? '. Hide lesson details' : '. Show lesson details'}</span>
        {total > 0 && (
          <span aria-hidden="true" className="flex shrink-0 items-center gap-1">
            {lesson.objectives.map((_, i) => (
              <span key={i} className="h-1 w-3.5 overflow-clip rounded-full bg-sky/20">
                {done.includes(i) && <span className={`block size-full origin-left rounded-full ${complete ? 'bg-correct' : 'bg-sky'} ${ENTER} ${fresh(i) ? 'starting:scale-x-0 starting:bg-white' : ''}`} />}
              </span>
            ))}
          </span>
        )}
      </button>
      {/* Always here, so a change in it is read out. */}
      {total > 0 && (
        <span role="status" className="sr-only">
          {complete ? `Lesson complete: all ${total} objectives covered` : `${done.length} of ${total} objectives covered`}
        </span>
      )}

      {/* A finished lesson says so and offers the next one. It stays until the reader chooses: nothing moves on by itself. */}
      {complete && (
        <div className={`${FOLD} grid-rows-[1fr] ${celebrate ? 'starting:grid-rows-[0fr] starting:opacity-0' : ''}`}>
          <div className="min-h-0 overflow-hidden">
            <div className="flex min-h-11 items-center gap-2.5 pr-2 pb-2 pl-4">
              <span className={`grid size-5 shrink-0 place-items-center rounded-full bg-correct text-abyss ${ENTER} ${celebrate ? 'delay-150 starting:scale-0 starting:opacity-0' : ''}`}>
                <Icon name="check" className="size-3.5 [stroke-width:2.6]" />
              </span>
              <span className="min-w-0 flex-1 text-[15px]/5 font-semibold text-ice">Lesson complete</span>
              {next && (
                <button type="button" onClick={() => { setOpen(false); onLesson(next.id) }} aria-label={`Start the next lesson: ${next.title}`} className={`${button.primary} !min-h-10 !px-4`}>
                  Next lesson
                  <Icon name="arrow" className="size-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* The keyboard needs the room, so writing closes what was opened. */}
      <div onFocusCapture={() => setOpen(false)}>{children}</div>
    </nav>
  )
}
