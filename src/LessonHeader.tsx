import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

import { chapters } from './curriculum'
import { Icon, button } from './ui'

type Progress = Record<string, number[]>

// The objectives of a lesson that have been covered, each counted once and only if the lesson has it.
const coveredIn = (progress: Progress, lesson: { id: string; objectives: string[] }) =>
  [...new Set(progress[lesson.id] ?? [])].filter((i) => Number.isInteger(i) && i >= 0 && i < lesson.objectives.length)

const ENTER = 'transition-[scale,opacity,background-color] duration-420 ease-strong motion-reduce:transition-none'
// A row that opens from nothing, in the flow, so what is above it moves up instead of being covered.
const FOLD = 'grid transition-[grid-template-rows,opacity,visibility] duration-420 ease-strong motion-reduce:transition-none'
const STEP = `${button.ghost} min-w-0 flex-1 !justify-start gap-1.5 !px-3 text-left disabled:pointer-events-none disabled:opacity-30`

// The lesson's own bar, joined to the top of the composer it is given: which lesson this is and one
// mark per objective that fills as it is covered. Pressing it opens the rest upwards, in the flow of
// the page: the chapter, the objectives, the lessons either side, and every lesson a press away.
export function LessonHeader({ id, progress, onLesson, children }: { id: string; progress: Progress; onLesson: (id: string) => void; children?: ReactNode }) {
  const lessons = chapters.flatMap((chapter) => chapter.lessons)
  const at = lessons.findIndex((lesson) => lesson.id === id)
  const lesson = lessons[at]
  const done = lesson ? coveredIn(progress, lesson) : []

  // What was covered when this last rendered. Only a mark that fills while the reader watches moves:
  // opening a lesson, or jumping to another, shows it as it stands.
  const before = useRef({ id, done })
  useEffect(() => void (before.current = { id, done }))
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [id])
  const panel = useId()
  const toggle = useRef<HTMLButtonElement>(null)
  if (!lesson) return null

  const chapterAt = chapters.findIndex((chapter) => chapter.lessons.includes(lesson))
  const total = lesson.objectives.length
  const complete = total > 0 && done.length === total
  const fresh = (i: number) => before.current.id === id && !before.current.done.includes(i)
  const celebrate = before.current.id === id && before.current.done.length < total
  const prev = lessons[at - 1]
  const next = lessons[at + 1]
  const go = (to: string) => {
    setOpen(false)
    onLesson(to)
  }

  return (
    <nav
      aria-label="Lesson"
      className="w-full rounded-[28px] bg-raised inset-ring inset-ring-sky/14"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        setOpen(false)
        toggle.current?.focus()
      }}
    >
      {/* Never taller than about half the screen, so the bar and the composer stay in view on a phone. */}
      <div id={panel} inert={!open} className={`${FOLD} ${open ? 'grid-rows-[1fr]' : 'invisible grid-rows-[0fr] opacity-0'}`}>
        <div className="min-h-0 overflow-hidden">
          <div className="max-h-[clamp(96px,calc(var(--seen,100dvh)-350px),min(52dvh,480px))] overflow-y-auto overscroll-contain px-5 pt-5 pb-1 [scrollbar-width:thin]">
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

            <div className="mt-4 flex gap-2">
              <button type="button" disabled={!prev} onClick={() => prev && go(prev.id)} aria-label={prev ? `Previous lesson: ${prev.title}` : 'Previous lesson'} className={STEP}>
                <Icon name="prev" className="size-5 shrink-0 text-mist" />
                <span className="truncate">{prev ? prev.title : 'Previous'}</span>
              </button>
              <button type="button" disabled={!next} onClick={() => next && go(next.id)} aria-label={next ? `Next lesson: ${next.title}` : 'Next lesson'} className={`${STEP} flex-row-reverse !text-right`}>
                <Icon name="next" className="size-5 shrink-0 text-mist" />
                <span className="truncate">{next ? next.title : 'Next'}</span>
              </button>
            </div>

            {chapters.map((chapter, n) => (
              <section key={chapter.id} aria-label={`Chapter ${n + 1}: ${chapter.title}`} className="mt-4 last:pb-3">
                <h3 className="px-3 pb-1 text-[12.5px]/4 font-medium text-haze">
                  Chapter {n + 1} · {chapter.title}
                </h3>
                <ul>
                  {chapter.lessons.map((item) => {
                    const count = coveredIn(progress, item).length
                    const all = item.objectives.length
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => go(item.id)}
                          aria-current={item.id === id ? 'true' : undefined}
                          className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px]/5 transition-colors duration-150 hover:bg-sky/15 ${item.id === id ? 'bg-sky/8 font-semibold text-ice' : 'font-medium text-mist'}`}
                        >
                          <span className="min-w-0 flex-1 text-pretty">{item.title}</span>
                          {all > 0 && count === all ? (
                            <>
                              <Icon name="check" className="size-4 text-correct" />
                              <span className="sr-only">Complete</span>
                            </>
                          ) : (
                            count > 0 && (
                              <span className="text-[12.5px]/4 font-medium text-haze tabular-nums">
                                {count}
                                <span aria-hidden="true">/</span>
                                <span className="sr-only"> of </span>
                                {all}
                              </span>
                            )
                          )}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ))}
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
        <span className="sr-only">{open ? '. Hide lesson details' : '. Show lesson details and all lessons'}</span>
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
                <button type="button" onClick={() => go(next.id)} aria-label={`Start the next lesson: ${next.title}`} className={`${button.primary} !min-h-10 !px-4`}>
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
