import { z } from 'zod'
import type { AgentVisual } from '../contracts'

const metadata = z.object({
  searchEntryPoint: z.object({ renderedContent: z.string() }).nullish(),
  groundingChunks: z.array(z.object({
    web: z.object({ uri: z.string(), title: z.string().nullish() }).nullish(),
  })).nullish(),
})

// Only accept metadata from the Google provider, never Markdown or tool arguments.
export function webSources(steps: unknown[]): Extract<AgentVisual, { kind: 'webSources' }> | undefined {
  const urls = new Map<string, string>()
  const widgets = new Set<string>()
  for (const step of steps) {
    const data = metadata.safeParse(step).data
    if (data?.searchEntryPoint?.renderedContent) widgets.add(data.searchEntryPoint.renderedContent)
    for (const { web } of data?.groundingChunks ?? []) {
      if (!web || !URL.canParse(web.uri)) continue
      const url = new URL(web.uri)
      if (url.protocol === 'https:') urls.set(web.uri, web.title || url.hostname)
    }
  }
  if (!urls.size && !widgets.size) return
  return { kind: 'webSources', links: [...urls].map(([url, title]) => ({ title, url })), suggestions: [...widgets] }
}
