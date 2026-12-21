import { z } from 'zod'
import { youtube } from '../youtube'

export const groundingMetadata = z.object({
  groundingChunks: z.array(z.object({
    web: z.object({ uri: z.string(), title: z.string().nullish() }).nullish(),
  })),
})

export type WebSource = { url: string; title: string; video?: string }

type RequestRedirect = (url: URL, init: RequestInit) => Promise<Response>

// Keep Google's original URI for matching support indices and literal citations.
// Inspect only the first response from Google's redirect service, never fetch its target.
async function videoDestination(url: URL, signal: AbortSignal, request: RequestRedirect) {
  try {
    const response = await request(url, { redirect: 'manual', signal })
    void response.body?.cancel().catch(() => {})
    const location = response.headers.get('location')
    if (response.status >= 300 && response.status < 400 && location && youtube(location))
      return new URL(location).href
  } catch {
    // On timeout or failure the original grounded link is still usable.
  }
}

export async function addSources(links: WebSource[], step: z.infer<typeof groundingMetadata>, abort?: AbortSignal, request: RequestRedirect = fetch) {
  const signal = AbortSignal.any([AbortSignal.timeout(2500), ...(abort ? [abort] : [])])
  // Bound parallel lookups per search, matching the passage limit.
  const pending: Promise<void>[] = []
  for (const { web } of step.groundingChunks) {
    if (!web || !URL.canParse(web.uri) || links.some(link => link.url === web.uri)) continue
    const url = new URL(web.uri)
    if (url.protocol !== 'https:' || url.username || url.password) continue
    const link: WebSource = { url: web.uri, title: web.title || url.hostname }
    links.push(link)
    if (youtube(web.uri)) link.video = web.uri
    else if (pending.length < 16 && url.origin === 'https://vertexaisearch.cloud.google.com' && url.pathname.startsWith('/grounding-api-redirect/')) {
      pending.push(videoDestination(url, signal, request).then(video => { if (video) link.video = video }))
    }
  }
  await Promise.all(pending)
}
