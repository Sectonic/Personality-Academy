import type { EntryContext } from './entry'
import { findLesson } from './lessons'

export type Origin = { place: string; detail?: string; code?: boolean }

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

// Public snapshots only need the label, not the prompt context or private lesson progress.
export function describeOrigin(entry: EntryContext): Origin {
  switch (entry.kind) {
    case 'lesson':
      return { place: 'Lesson', detail: findLesson(entry.id)?.title }
    case 'chart': {
      const code = /^Chart: (.+?)(?:\. Fully resolved| \(\? marks)/m.exec(entry.summary)?.[1]
      return { place: 'Type Chart', detail: code && /[A-Za-z]/.test(code) ? code : 'Unknown type', code: true }
    }
    case 'search':
      return { place: 'Type Search', detail: entry.people.length ? plural(entry.people.length, 'person', 'people') : undefined }
    case 'analytics':
      return { place: 'Analytics', detail: entry.charts.length ? plural(entry.charts.length, 'chart', 'charts') : undefined }
  }
}
