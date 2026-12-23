import type { EntryContext } from './entry'
import { findLesson } from './lessons'
import { chipsOf } from './search-filter'

export type Origin = { place: string; detail?: string; code?: boolean }

const plural = (n: number, one: string, many: string) => `${n.toLocaleString('en')} ${n === 1 ? one : many}`

// Public snapshots only need the label, not the prompt context or private lesson progress.
export function describeOrigin(entry: EntryContext): Origin {
  switch (entry.kind) {
    case 'lesson':
      return { place: 'Lesson', detail: findLesson(entry.id)?.title }
    case 'chart': {
      const code = /^Chart: (.+?)(?:\. Fully resolved| \(\? marks)/m.exec(entry.summary)?.[1]
      return { place: 'Type Chart', detail: code && /[A-Za-z]/.test(code) ? code : 'Unknown type', code: true }
    }
    case 'search': {
      const { filter, people } = entry
      const on = filter && [filter.name && `“${filter.name}”`, ...chipsOf(filter).map((chip) => chip.label)].filter(Boolean).join(', ')
      const count = filter ? entry.total : people.length || undefined
      return { place: 'Type Search', detail: [on, count !== undefined && plural(count, 'person', 'people')].filter(Boolean).join(' · ') || undefined }
    }
    case 'analytics':
      return { place: 'Analytics' }
  }
}
