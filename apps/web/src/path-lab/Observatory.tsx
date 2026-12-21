import { LearningPath } from '../LearningPath'
import { chapters } from '../curriculum'

// The lab's view of the real Learn page: its first two chapters, with two lessons finished and the third under way.
const COURSE = chapters.slice(0, 2)
const [first, second, third] = COURSE[0].lessons
const PROGRESS = { [first.id]: first.objectives.map((_, i) => i), [second.id]: second.objectives.map((_, i) => i), [third.id]: [0] }

export function Observatory({ onLesson }: { onLesson: (id: string) => void }) {
  return <LearningPath course={COURSE} minimap={false} progress={PROGRESS} onLesson={onLesson} />
}
