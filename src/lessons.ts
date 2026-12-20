import { chapters } from './curriculum'

export const lessons = chapters.flatMap(chapter => chapter.lessons)
export const findLesson = (id: string) => lessons.find(lesson => lesson.id === id)

export function lessonTitle(id: string, fallback: string, renamed = false, compact = false) {
  if (renamed) return fallback
  const lesson = findLesson(id)
  if (!lesson) return fallback
  const chapter = chapters.findIndex(c => c.lessons.includes(lesson)) + 1
  return `${compact ? 'Ch' : 'Chapter'} ${chapter}: ${lesson.title}`
}

export function coveredFor(id: string, indices: readonly number[]) {
  const size = findLesson(id)?.objectives.length ?? 0
  return [...new Set(indices.filter(i => Number.isInteger(i) && i >= 0 && i < size))].sort((a, b) => a - b)
}
