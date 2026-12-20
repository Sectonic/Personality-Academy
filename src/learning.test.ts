import { expect, test } from 'bun:test'
import { entryContext } from './entry'
import { lessons, coveredFor, lessonTitle } from './lessons'
import { updateProgress } from './useLearning'
import { history } from './transport'
import type { Thread } from './threads'
import { toolActivity } from './server/activity'

const id = lessons[0].id
const lesson: Thread = {
  id: crypto.randomUUID(), title: 'Lesson', pinned: false, busy: false,
  entry: { kind: 'lesson', id, covered: [] },
  messages: [{ role: 'user', text: 'Start', seq: 0, queued: false, id: 'one' }],
}

test('lessons must belong to the curriculum and only known indices count', () => {
  expect(entryContext.safeParse(lesson.entry).success).toBe(true)
  expect(entryContext.safeParse({ ...lesson.entry, id: 'invented' }).success).toBe(false)
  expect(coveredFor(id, [0, 0, -1, 0.5, lessons[0].objectives.length])).toEqual([0])
})

test('a visit is distinct from coverage and stopped turns do not advance the path', () => {
  const visited = updateProgress({}, [lesson])
  expect(visited).toEqual({ [id]: [] })
  const reply = { id: 'two', seq: 0, role: 'bot' as const, text: 'Explanation', covered: [0] }
  for (const status of ['stopped', 'error', 'streaming'] as const) {
    const pending = { ...lesson, messages: [...lesson.messages, { ...reply, status }] }
    expect(updateProgress(visited, [pending])).toBe(visited)
    expect(history(pending).entry).toEqual(lesson.entry)
  }
  const done = { ...lesson, messages: [...lesson.messages, { ...reply, status: 'done' as const }] }
  const saved = updateProgress(visited, [done])
  expect(saved).toEqual({ [id]: [0] })
  expect(updateProgress(saved, [done])).toBe(saved)
  expect(history(done).entry).toEqual({ kind: 'lesson', id, covered: [0] })
})

test('activity labels only identify known tools', () => {
  expect(toolActivity('analytics')).toContain('Analyzing')
  expect(toolActivity('searchPeople')).toContain('directory')
  expect(toolActivity('raw query or unknown tool')).toBeUndefined()
})

test('lesson titles distinguish lessons within a chapter and preserve manual names', () => {
  expect(lessonTitle('claims', 'Old title')).toBe('Chapter 1: What OPS claims')
  expect(lessonTitle('bias', 'Old title')).toBe('Chapter 1: Why self-report fails')
  expect(lessonTitle('bias', '', false, true)).toBe('Ch 1: Why self-report fails')
  expect(lessonTitle('bias', 'My notes', true)).toBe('My notes')
  expect(lessonTitle('unknown', 'Saved title')).toBe('Saved title')
})

test('retrying a stopped welcome gets the opening cue until a lesson reply succeeds', () => {
  const retry = { ...lesson.messages[0], id: 'retry' }
  const response = { id: 'bot', seq: 1, role: 'bot' as const, text: '', status: 'stopped' as const }
  const messages = [lesson.messages[0], response, retry]
  expect(history({ ...lesson, messages }).firstTurn).toBe(true)
  expect(history({ ...lesson, messages, before: 'older' }).firstTurn).toBe(false)
  expect(history({ ...lesson, messages: [lesson.messages[0], { ...response, status: 'done' }, retry] }).firstTurn).toBe(false)
})
