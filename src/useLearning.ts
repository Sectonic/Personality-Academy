import { useMemo } from 'react'
import { coveredFor } from './lessons'
import type { Thread } from './threads'

type Progress = Record<string, number[]>

// A visit unlocks no skills. Only the objectives reported with a completed reply count.
// Include background conversations so leaving mid-reply doesn't discard progress.
export function updateProgress(previous: Progress, threads: readonly Thread[]) {
  let next = previous
  for (const { entry, messages } of threads) {
    if (entry?.kind !== 'lesson') continue
    const { id } = entry
    const known = next[id]
    const indices = messages.flatMap(m => m.role === 'bot' && m.status === 'done' ? m.covered ?? [] : [])
    const covered = coveredFor(id, [...(known ?? []), ...entry.covered, ...indices])
    if (known && known.length === covered.length) continue
    if (next === previous) next = { ...previous }
    next[id] = covered
  }
  return next
}

export function useLearning(threads: readonly Thread[], activeLesson?: string) {
  // History includes a compact progress summary for every lesson, even on a new device.
  // Never reuse one visitor's local progress after their session expires.
  const progress = useMemo(() => updateProgress({}, threads), [threads])
  const latest = threads.find(t => t.lessonId || t.entry?.kind === 'lesson')
  const lastLesson = activeLesson ?? (latest?.entry?.kind === 'lesson' ? latest.entry.id : latest?.lessonId ?? undefined)
  return { progress, lastLesson }
}
