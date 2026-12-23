import type { EntryContext } from './entry'

// Where a chat began, and nothing about what was on show there. A shared copy holds only this.
export type Origin = { place: string }

const PLACE: Record<EntryContext['kind'], string> = { lesson: 'Lesson', chart: 'Type Chart', search: 'Type Search', analytics: 'Analytics' }

export const describeOrigin = (entry: EntryContext): Origin => ({ place: PLACE[entry.kind] })
