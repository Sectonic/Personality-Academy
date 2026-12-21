import { createElement } from 'react'
import { Link } from '@tanstack/react-router'
import { Fieldwork } from './Fieldwork'
import { Observatory } from './Observatory'
import { Archipelago } from './Archipelago'

const examples = { Fieldwork, Observatory, Archipelago }
const concepts = Object.keys(examples) as (keyof typeof examples)[]
type LessonProps = { onLesson: (id: string) => void }

export function PathSwitch({ selected }: { selected: string }) {
  return (
    <nav aria-label="Path prototypes" className="mx-auto flex min-w-0 items-center gap-0.5 rounded-full bg-sky/10 p-0.5">
      {concepts.map((name, i) => (
        <Link
          key={name}
          to="/app"
          search={{ path: name.toLowerCase() }}
          resetScroll={false}
          aria-label={name}
          activeOptions={{ exact: true, includeSearch: true }}
          className={`flex h-10 min-w-11 items-center justify-center rounded-full px-2 text-[13px] font-semibold transition-colors sm:px-4 ${selected === name.toLowerCase() ? 'bg-ice text-abyss' : 'text-mist hover:text-ice'}`}
        >
          <span className="hidden min-[440px]:inline">{name}</span>
          <span className="min-[440px]:hidden">{'ABC'[i]}</span>
        </Link>
      ))}
    </nav>
  )
}

export function PathExample({ selected, onLesson }: LessonProps & { selected: string }) {
  const name = concepts.find(value => value.toLowerCase() === selected)
  return (
    <div className="mx-auto w-full max-w-[680px]" data-path-example={selected}>
      <span className="mb-4 block text-center text-sm font-semibold text-mist min-[440px]:hidden">{name}</span>
      {name && createElement(examples[name], { onLesson })}
    </div>
  )
}
