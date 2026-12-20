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

test('the panel has only the current chapter and objectives with one lesson title', () => {
  const out = header(lessons[0].id)
  for (const objective of lessons[0].objectives) expect(out).toContain(escaped(objective))
  expect(out.split(escaped(lessons[0].title))).toHaveLength(2)
  expect(out.match(/<button /g)).toHaveLength(1)
  expect(out).not.toContain(escaped(lessons[1].title))
  expect(out).not.toContain('all lessons')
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
