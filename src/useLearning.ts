import { useEffect, useState } from 'react'
import { coveredFor, lessons } from './lessons'
import type { Thread } from './threads'

type Progress = Record<string, number[]>
const key = 'pa:lessons:v1'

function readProgress(): Progress {
  const result: Progress = {}
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? '{}')
    for (const { id } of lessons) {
      if (Array.isArray(data?.[id])) result[id] = coveredFor(id, data[id])
    }
  } catch { /* Storage may be disabled. Keep the current session usable. */ }
  return result
}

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
  const [lastLesson, setLastLesson] = useState<string>()
  useEffect(() => {
    if (activeLesson) setLastLesson(activeLesson)
    try {
      if (activeLesson) localStorage.setItem(key + ':last', activeLesson)
      else setLastLesson(localStorage.getItem(key + ':last') ?? undefined)
    } catch { /* Session only. */ }
  }, [activeLesson])
  const [progress, setProgress] = useState<Progress>({})
  useEffect(() => {
    setProgress(readProgress())
    const sync = (event: StorageEvent) => {
      if (event.key === key) setProgress(readProgress())
    }
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])
  useEffect(() => {
    setProgress(previous => updateProgress(previous, threads))
  }, [threads])
  useEffect(() => {
    if (!Object.keys(progress).length) return
    try { localStorage.setItem(key, JSON.stringify(progress)) } catch { /* Session only. */ }
  }, [progress])
  return { progress, lastLesson }
}
