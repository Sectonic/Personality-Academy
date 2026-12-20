import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { LearningPath } from './LearningPath'
import { chapters } from './curriculum'

const lessons = chapters.flatMap((chapter) => chapter.lessons)
const draw = (progress: Record<string, number[]>) => renderToStaticMarkup(<LearningPath onLesson={() => {}} progress={progress} />)
const complete = (lesson: (typeof lessons)[number]) => lesson.objectives.map((_, i) => i)

test('every lesson is a stop on the path, and a new learner is offered the first', () => {
  const out = draw({})
  for (const lesson of lessons) expect(out).toContain(`aria-label="${lesson.title}. Not started"`)
  expect(out).toMatch(new RegExp(`aria-label="${lessons[0].title}\\. Not started" aria-current="step"[^>]*><span[^>]*>Start<`))
  expect(out.match(/aria-current="step"/g)).toHaveLength(1)
})

test('every chapter has a heading, its own count and a place in both chapter navigations', () => {
  const [first, second] = chapters[0].lessons
  const out = draw({ [first.id]: complete(first), [second.id]: complete(second) })
  expect(out).toContain(`2/${chapters[0].lessons.length}<span class="sr-only"> lessons complete</span>`)
  expect(out).toContain('aria-label="Jump to chapter"')
  chapters.forEach((chapter, c) => {
    expect(out).toContain(`id="learn-${chapter.id}"`)
    expect(out).toContain(`>${chapter.title}</h2>`)
    expect(out).toContain(`<option value="${chapter.id}"`)
    expect(out).toContain(`Chapter ${c + 1}: </span>${chapter.title}`)
  })
  // Before anything has scrolled, the first chapter is the active one.
  expect(out.match(/aria-current="true"/g)).toHaveLength(1)
})

test('continue is on the first lesson that is not complete', () => {
  const [first, second, third] = lessons
  const out = draw({ [first.id]: complete(first), [second.id]: [0, 0, 99], [third.id]: [] })
  expect(out).toContain(`aria-label="${first.title}. Complete"`)
  expect(out).toMatch(new RegExp(`aria-label="${second.title}\\. 1 of ${second.objectives.length} covered" aria-current="step"[^>]*><span[^>]*>Continue<`))
  expect(out).toContain(`aria-label="${third.title}. 0 of ${third.objectives.length} covered"`)
})

test('a finished course offers nothing to continue', () => {
  const out = draw(Object.fromEntries(lessons.map((lesson) => [lesson.id, complete(lesson)])))
  expect(out).not.toMatch(/>Continue<|>Start<|aria-current="step"/)
  for (const chapter of chapters) expect(out).toContain(`${chapter.lessons.length}/${chapter.lessons.length}<span class="sr-only"> lessons complete</span>`)
})

test('a learner jumping ahead can continue there without covering skipped lessons', () => {
  const lesson = lessons[10]
  const out = renderToStaticMarkup(<LearningPath lastLesson={lesson.id} onLesson={() => {}} progress={{ [lesson.id]: [0] }} />)
  expect(out).toMatch(new RegExp(`aria-label="${lesson.title}\\. 1 of ${lesson.objectives.length} covered" aria-current="step"`))
  expect(out).toContain(lessons[0].title + '. Not started')
})

test('a shorter course draws only its own chapters and no chapter navigation', () => {
  const out = renderToStaticMarkup(<LearningPath course={chapters.slice(0, 2)} minimap={false} onLesson={() => {}} progress={{}} />)
  expect(out).not.toContain('Jump to chapter')
  expect(out).not.toContain(chapters[2].title)
})
