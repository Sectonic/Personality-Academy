import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { LessonPreview } from './LessonPreview'
import { chapters } from './curriculum'

const chapter = chapters[1]
const lesson = chapter.lessons[0]
const draw = (progress: Record<string, number[]>, id = lesson.id) => renderToStaticMarkup(<LessonPreview id={id} progress={progress} onStart={() => {}} onClose={() => {}} />)

test('a new lesson shows its chapter, title and objectives, and offers to start', () => {
  const out = draw({})
  expect(out).toContain(`Chapter 2 · ${chapter.title}`)
  expect(out).toContain(`${lesson.title}</h2>`)
  for (const objective of lesson.objectives) expect(out).toContain(objective)
  expect(out).toContain('>Not started<')
  expect(out).toContain('>Start lesson<')
  expect(out).toContain('aria-label="Close"')
  expect(out).not.toContain('covered')
})

test('the agent’s cue and sources never reach the learner', () => {
  for (const { id, cue, sources = [] } of chapters.flatMap((c) => c.lessons)) {
    const out = draw({}, id)
    expect(out).not.toContain(cue)
    for (const source of sources) expect(out).not.toContain(`>${source}<`)
  }
})

test('a visited lesson continues, counting each real objective once', () => {
  expect(draw({ [lesson.id]: [] })).toContain(`>0 of ${lesson.objectives.length} covered<`)
  const out = draw({ [lesson.id]: [0, 0, 99] })
  expect(out).toContain(`>1 of ${lesson.objectives.length} covered<`)
  expect(out).toContain('>Continue<')
  expect(out.match(/ \(covered\)/g)).toHaveLength(1)
  expect(out.match(/ \(not covered yet\)/g)).toHaveLength(lesson.objectives.length - 1)
})

test('a finished lesson is complete and offers a revisit', () => {
  const out = draw({ [lesson.id]: lesson.objectives.map((_, i) => i) })
  expect(out).toContain('>Complete<')
  expect(out).toContain('>Revisit<')
})

test('an unknown lesson draws nothing', () => {
  expect(draw({}, 'no-such-lesson')).toBe('')
})
