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

test('a chat says only where it began, whatever was on show there', () => {
  const lesson = chapters[0].lessons[0]
  const entries: [EntryContext, string][] = [
    [{ kind: 'search', page: 0, people: [] }, 'From Type Search'],
    [{ kind: 'search', page: 1, people: ['Prince'], total: 81, filter: { name: 'pri', lead: 'Observer', last: 'B' } }, 'From Type Search'],
    [{ kind: 'chart', summary: summaryOf({ lead: 'Observer' }) }, 'From Type Chart'],
    [{ kind: 'analytics', charts: [] }, 'From Analytics'],
    [{ kind: 'lesson', id: lesson.id, covered: [] }, 'From Lesson'],
  ]
  for (const [entry, label] of entries) expect(text(attachment(entry))).toBe(label)
})
