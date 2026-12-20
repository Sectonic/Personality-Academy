import type { AgentVisual } from './contracts'
import { Icon } from './ui'

// What a reply that searched the web brings with it: the pages it drew on, and the searches Google
// suggests alongside. Google supplies each suggestion as a piece of HTML that has to be shown as given.
export type WebSources = Extract<AgentVisual, { kind: 'webSources' }>

// Everything a suggestion's own page is allowed to do: style itself, and nothing else. It cannot run
// script, load a picture, a font or a frame, send a form, or change where its links point.
export const SUGGESTION_POLICY = "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
// What its frame is allowed to do: open the search it links to, in a new tab of its own. It has no
// scripts and is not treated as part of this site, so it can read nothing here.
export const SUGGESTION_SANDBOX = 'allow-popups allow-popups-to-escape-sandbox'

// The page a suggestion is shown in. The policy comes first, before a single character of the HTML
// that was supplied, so it governs all of it. Links open in a new tab.
export function suggestionPage(html: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${SUGGESTION_POLICY}"><meta name="color-scheme" content="dark"><base target="_blank"><style>html,body{margin:0;background:transparent;overflow:hidden}</style></head><body>${html}</body></html>`
}

const web = (url: string) => /^https?:\/\//i.test(url)
const host = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

// A source link, in this site's own blue over navy. It is the size of one of Google's chips, 32 high
// with 14 on 20 text, so the two rows sit on the same baseline rhythm.
const PILL =
  'relative mx-2 inline-flex h-8 max-w-[calc(100%-16px)] items-center rounded-full bg-sky/8 px-4 text-sm/5 font-semibold text-ice inset-ring inset-ring-sky/25 transition-colors duration-150 after:absolute after:inset-x-0 after:-inset-y-1.5 hover:bg-sky/15'

// The local prototype shows citations only, including for previously saved replies.
export function WebSourcesCard({ visual }: { visual: WebSources }) {
  const links = (visual.links ?? []).filter((link) => web(link.url))
  const suggestions = import.meta.env.DEV ? [] : (visual.suggestions ?? []).filter((html) => html.trim())
  if (!links.length && !suggestions.length) return null
  return (
    <aside aria-label="Sources from the web" className="grid min-w-0 gap-1">
      {links.length > 0 && (
        <div className="relative pl-[34px]">
          <Icon name="external" className="absolute top-[7px] left-3 size-[18px] text-sky/80" />
          <ul aria-label="Sources" className="flex flex-wrap gap-y-1.5">
            {links.map((link, n) => (
              <li key={n} className="contents">
                <a href={link.url} target="_blank" rel="noopener noreferrer" className={PILL}>
                  <span className="truncate">{link.title.trim() || host(link.url)}</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
      {suggestions.map((html, n) => (
        // One row of Google's own chips, exactly as supplied. It scrolls sideways inside itself.
        <iframe key={n} title="Google Search suggestions" sandbox={SUGGESTION_SANDBOX} srcDoc={suggestionPage(html)} referrerPolicy="no-referrer" loading="lazy" style={{ colorScheme: 'dark' }} className="block h-12 w-full border-0" />
      ))}
    </aside>
  )
}
