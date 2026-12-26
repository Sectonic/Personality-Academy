import { expect, test } from 'bun:test'
import { chapters, lessonPrompt } from './curriculum'
import { parseType } from './codec'
import { lint } from './notation'
import { ORDERS } from './ops'

const lessons = chapters.flatMap((c) => c.lessons)

test('eleven chapters in course order, three to five lessons each, with unique short slugs', () => {
  expect(chapters.map((c) => c.title)).toEqual([
    'Thinking Objectively', 'Human Needs', 'The Letters', 'The Functions', 'The Animals', 'Energy and Information',
    'Modalities', 'Social Types', 'Reading a Type', 'Typing Yourself', 'Typing Others',
  ])
  for (const c of chapters) {
    expect(c.lessons.length).toBeGreaterThanOrEqual(3)
    expect(c.lessons.length).toBeLessThanOrEqual(5)
  }
  const ids = [...chapters, ...lessons].map((x) => x.id)
  expect(new Set(lessons.map((l) => l.id)).size).toBe(lessons.length)
  expect(new Set(chapters.map((c) => c.id)).size).toBe(chapters.length)
  for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  for (const id of ids) expect(id.length).toBeLessThanOrEqual(16)
  for (const l of lessons) {
    expect(l.objectives.length).toBeGreaterThanOrEqual(3)
    expect(l.objectives.length).toBeLessThanOrEqual(4)
  }
})

test('every ebook topic is taught somewhere', () => {
  const topics = [
    'Introduction', 'Saviors & Demons', 'The 4 Letters', 'Introverted & Extroverted', 'The 8 Functions',
    'The 4 Quadras', 'The Function Stack', 'The 16 Types', 'The 4 Human Needs', 'The Jumpers (32 Types)',
    'The 4 Animals', 'Information & Energy Animals', 'Savior & Demon Animals', 'Information & Energy Dominant Types',
    'Introvert & Extrovert Dominant Types', 'The 128 Types', 'The 4 Sexual Versions', 'The 4 Modalities',
    'The 512 Types', 'The 4 Social Types', 'Dashboard Activation',
  ]
  expect([...new Set(lessons.flatMap((l) => l.sources ?? []))].sort()).toEqual(topics.sort())
})

test('cues only name real tools, valid type codes and legal Animal orders', () => {
  const text = lessons.map((l) => l.cue).join('\n')
  const codes = text.match(/[MF]{2} [NSTF][ei]\/[NSTF][ei] [SCBP]{2}\/[SCBP]\([SCBP]\)/g)!
  expect(codes.length).toBeGreaterThan(3)
  for (const code of codes) expect(parseType(code)).not.toBeNull()
  for (const order of text.match(/\b[SCBP]{4}\b/g)!) expect(ORDERS).toContain(order as (typeof ORDERS)[number])
  for (const [, dimension] of text.matchAll(/dimension (\w+)/g))
    expect(['lead', 'family', 'stack', 'lastAnimal', 'social']).toContain(dimension)
  for (const [, axis] of text.matchAll(/\bax[ie]s (\w+)/g))
    expect(['energy', 'gathering', 'perception', 'judgment', 'modality']).toContain(axis)
})

test('the prompt numbers objectives from zero, marks taught ones and points at the next', () => {
  const [first] = lessons
  const fresh = lessonPrompt(first.id, [])
  first.objectives.forEach((o, i) => expect(fresh).toContain(`${i}. ${o}`))
  expect(fresh).not.toContain('(already taught)')
  expect(fresh).toContain('Teach objective 0 next')
  expect(fresh).toContain('Explain the whole target idea')

  const partial = lessonPrompt(first.id, [0, 2, 99])
  expect(partial.match(/\(already taught\)/g)).toHaveLength(2)
  expect(partial).toContain('Teach objective 1 next')

  const all = first.objectives.map((_, i) => i)
  expect(lessonPrompt(first.id, all)).toContain(`the next lesson is “${lessons[1].title}”`)
  expect(lessonPrompt(lessons.at(-1)!.id, [0, 1, 2, 3])).toContain('last lesson of the course')
  expect(() => lessonPrompt('nope', [])).toThrow('Unknown lesson')
  for (const l of lessons) expect(lessonPrompt(l.id, []).length).toBeLessThan(4000)
})

test('every lesson is told to draw, with several examples that all render', () => {
  for (const lesson of lessons) {
    const examples = lessonPrompt(lesson.id, []).match(/::?\w+\[[^\]]+\]/g) ?? []
    expect(lint(examples.join('\n\n'))).toEqual([])
    expect(new Set(examples).size).toBeGreaterThan(2)
    for (const opening of [true, false]) expect(lessonPrompt(lesson.id, [], opening)).toContain('every reply that teaches')
    expect(lessonPrompt(lesson.id, [])).not.toContain('undefined')
  }
})

test('the first lesson explains a concrete choice before a chart and never restarts on resume', () => {
  const opening = lessonPrompt('claims', [])
  expect(opening).toContain('Welcome the learner')
  expect(opening.indexOf('256 of 512')).toBeGreaterThan(0)
  expect(opening.indexOf('::checklist[blank]')).toBeGreaterThan(opening.indexOf('256 of 512'))
  for (const lesson of lessons) {
    const resumed = lessonPrompt(lesson.id, [], false)
    expect(resumed).not.toContain('Suggested opening move')
    expect(resumed).toContain('Continue from the latest message')
  }
})
