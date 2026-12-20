import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { chapters } from './curriculum'
import { LessonHeader } from './LessonHeader'

const lessons = chapters.flatMap((chapter) => chapter.lessons)
const header = (id: string, progress: Record<string, number[]> = {}) => renderToStaticMarkup(<LessonHeader id={id} progress={progress} onLesson={() => {}} />)
const escaped = (s: string) => s.replace(/&/g, '&amp;').replace(/'/g, '&#x27;').replace(/"/g, '&quot;')

test('the bar names the lesson and starts closed, and nothing is drawn for a lesson that does not exist', () => {
  expect(header('no-such-lesson')).toBe('')
  const out = header(lessons[0].id)
  expect(out).toContain(`Chapter 1 · ${escaped(chapters[0].title)}`)
  expect(out).toContain(escaped(lessons[0].title))
  expect(out).toContain('aria-expanded="false"')
  expect(out).toMatch(/<div id="[^"]+" inert=""/)
})

test('the composer it is given sits inside the same surface, after the bar', () => {
  const out = renderToStaticMarkup(<LessonHeader id={lessons[0].id} progress={{}} onLesson={() => {}}><form data-composer="" /></LessonHeader>)
  expect(out.indexOf('data-composer')).toBeGreaterThan(out.indexOf('aria-expanded'))
  expect(out.endsWith('</nav>')).toBe(true)
})

test('what opens holds the objectives of this lesson and every lesson of the course', () => {
  const out = header(lessons[0].id)
  for (const objective of lessons[0].objectives) expect(out).toContain(escaped(objective))
  for (const lesson of lessons) expect(out).toContain(`>${escaped(lesson.title)}</span>`)
  expect(out.match(/aria-current="true"/g)).toHaveLength(1)
})

test('previous and next name the lesson they go to, and stop at either end', () => {
  const first = header(lessons[0].id)
  expect(first).toMatch(/<button type="button" disabled="" aria-label="Previous lesson"/)
  if (lessons[1]) expect(first).toContain(`aria-label="Next lesson: ${escaped(lessons[1].title)}"`)
  const last = header(lessons[lessons.length - 1].id)
  expect(last).toMatch(/<button type="button" disabled="" aria-label="Next lesson"/)
})

test('progress counts each covered objective once, ignores ones the lesson does not have, and says when all are covered', () => {
  const lesson = lessons.find((l) => l.objectives.length > 1)!
  const total = lesson.objectives.length
  expect(header(lesson.id)).toContain(`0 of ${total} objectives covered`)
  expect(header(lesson.id, { [lesson.id]: [0, 0, 99, -1] })).toContain(`1 of ${total} objectives covered`)
  expect(header(lesson.id, { [lesson.id]: lesson.objectives.map((_, i) => i) })).toContain(`Lesson complete: all ${total} objectives covered`)
})

test('a finished lesson offers the next one, and an unfinished one does not', () => {
  const [lesson, next] = lessons
  expect(header(lesson.id, { [lesson.id]: [0] })).not.toContain('Start the next lesson')
  expect(header(lesson.id, { [lesson.id]: lesson.objectives.map((_, i) => i) })).toContain(`aria-label="Start the next lesson: ${escaped(next.title)}"`)
  const last = lessons[lessons.length - 1]
  const out = header(last.id, { [last.id]: last.objectives.map((_, i) => i) })
  expect(out).toContain('Lesson complete')
  expect(out).not.toContain('Start the next lesson')
})
