import { previewMeta, site } from '../seo'
import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { Landing } from '../landing'
import { parseType } from '../codec'
import { codeOf, PEOPLE } from '../ops'
import { requestedRows } from '../server/spectra'

// Share chat's rankings without shipping the full type table to the browser.
const exampleSpectra = createServerFn({ method: 'GET' }).handler(async () => {
  const people = [PEOPLE['will-smith'], PEOPLE['keanu-reeves']]
  const groups = people.map((person) => {
    const type = parseType(codeOf(person))
    if (!type) throw new Error(`Invalid homepage type for ${person.name}`)
    return { label: person.name, matches: [type] }
  })
  return requestedRows(['extroversion', 'thinking', 'gather', 'intuition'], groups)
})

export const Route = createFileRoute('/')({
  head: () => ({
    meta: previewMeta(),
    links: [{ rel: 'canonical', href: site + '/' }],
    scripts: [{ type: 'application/ld+json', children: JSON.stringify({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: 'Personality Academy',
      url: site + '/',
      inLanguage: 'en',
      description: 'Learn Objective Personality through chat, type diagrams and visual comparisons.',
    }) }],
  }),
  loader: () => exampleSpectra(),
  staleTime: Infinity,
  component: Home,
})

function Home() {
  return <Landing spectrumRows={Route.useLoaderData()} />
}
