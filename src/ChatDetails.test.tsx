import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { Activity, WorkspaceAttachment } from './ChatDetails'
import { summaryOf } from './coins'
import { chapters } from './curriculum'
import type { EntryContext } from './entry'

const activity = (steps: string[], busy: boolean) => renderToStaticMarkup(<Activity steps={steps} busy={busy} />)
const attachment = (entry: EntryContext) => renderToStaticMarkup(<WorkspaceAttachment entry={entry} />)
const text = (out: string) => out.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()

test('a reply that is working says the step it is on, or that it is thinking before the first', () => {
  expect(text(activity([], true))).toBe('Thinking')
  expect(activity([], true)).not.toContain('<button')
  const out = activity(['Searching people', 'Reading Will Smith'], true)
  expect(out).toContain('Reading Will Smith')
  expect(out).toContain('<button')
  expect(out).not.toContain('2 steps')
})

test('a finished reply folds its steps to a count, folds even a single step, and shows nothing without any', () => {
  expect(activity([], false)).toBe('')
  expect(text(activity(['Searching people'], false))).toContain('1 step')
  expect(activity(['Searching people'], false)).toContain('<button')
  const out = activity(['Searching people', 'Reading Will Smith', 'Comparing traits'], false)
  expect(text(out)).toContain('3 steps')
  expect(out).not.toContain('animate-pulse')
})

test('a chart is labelled with its code, and one with nothing chosen is an unknown type, never question marks', () => {
  expect(text(attachment({ kind: 'chart', summary: summaryOf({}) }))).toBe('Asked from Type Chart · Unknown type')
  expect(text(attachment({ kind: 'chart', summary: 'not a summary' }))).toBe('Asked from Type Chart · Unknown type')
  const partial = text(attachment({ kind: 'chart', summary: summaryOf({ lead: 'Observer' }) }))
  expect(partial).toMatch(/^Asked from Type Chart · \S.*[A-Za-z]/)
  expect(partial).not.toContain('marks what is unknown')
})

test('search, analytics and a lesson each say where the chat began', () => {
  expect(text(attachment({ kind: 'search', page: 0, people: [] }))).toBe('Asked from Type Search')
  expect(text(attachment({ kind: 'search', page: 0, people: ['A', 'B'] }))).toBe('Asked from Type Search · 2 people')
  expect(text(attachment({ kind: 'analytics', charts: [] }))).toBe('Asked from Analytics')
  const lesson = chapters[0].lessons[0]
  expect(text(attachment({ kind: 'lesson', id: lesson.id, covered: [] }))).toBe(`Asked from Lesson · ${lesson.title}`)
  expect(text(attachment({ kind: 'lesson', id: 'no-such-lesson', covered: [] }))).toBe('Asked from Lesson')
})
