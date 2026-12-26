import { memo, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import type { Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import type { ElementContent, Root } from 'hast'

import { youtube } from './youtube'
import { hold } from './notation'
import { notation, notationComponents } from './notation-view'

// While a reply is still arriving, a bold mark may be open with its closing mark not here yet. Close
// it, so the words after it are bold already and no asterisks flash on screen. A mark with nothing
// after it yet is left out until its first word arrives.
export function settle(text: string): string {
  if ((text.match(/\*\*/g)?.length ?? 0) % 2 === 0) return text
  return /\*\*\s*$/.test(text) ? text.replace(/\*\*\s*$/, '') : `${text}**`
}

// The one HTML tag a reply can use. A table cell has no other way to start a new line. Only the bare
// tag counts: with an attribute, or any other name, it is shown as the text it is. HTML is never
// drawn, so Markdown's HTML blocks are turned off: a line that starts with <br> would otherwise make
// plain text of everything down to the next empty line, a table included.
const BREAK = /^<br\s*\/?>$/i
type Written = { type: string; value?: string; children?: Written[] }
function lineBreaks(this: { data(): object }) {
  const data: { micromarkExtensions?: object[] } = this.data()
  ;(data.micromarkExtensions ??= []).push({ disable: { null: ['htmlFlow'] } })
  const walk = (node: Written) => {
    node.children?.forEach((child, i, all) => {
      if (child.type === 'html' && BREAK.test(child.value ?? '')) all[i] = { type: 'break' }
      else walk(child)
    })
  }
  return (tree: unknown) => walk(tree as Written)
}
// The first characters of a <br> whose end is not here yet, left out until it is.
const HALF_BREAK = /<(?:b(?:r\s*\/?)?)?$/i

// A picture in a reply may come from any address that is plain https: a named host, not a bare
// machine name or a number, with no name or password in it. Anything else is not fetched.
export function picture(url: string): boolean {
  try {
    const at = new URL(url)
    return at.protocol === 'https:' && !at.username && !at.password && at.hostname.includes('.') && !/^[\d.]+$|^\[/.test(at.hostname) && /^https:\/\//i.test(url)
  } catch {
    return false
  }
}

// Only ordinary web and mail addresses become links, and only a plain https address becomes a
// picture. Anything else is left as plain words.
const safe = (url: string, key: string) => (key === 'src' ? (picture(url) ? url : '') : /^(https?:\/\/|mailto:)/i.test(url) ? url : '')

// A picture in a reply: never wider than the column or taller than a comfortable glance, loaded only
// when it is near the screen, and fetched without saying which page asked. If it fails to load, or
// was never allowed, its description stands in for it.
function Picture({ src, alt }: { src?: string; alt?: string }) {
  const [failed, setFailed] = useState(false)
  if (!src || !picture(src) || failed) return alt ? <span className="text-mist">{alt}</span> : null
  return <img src={src} alt={alt ?? ''} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} className="my-1 inline-block h-auto max-h-[340px] w-auto max-w-full rounded-2xl align-top ring-1 ring-sky/20" />
}

// A YouTube video, played in place. It comes from YouTube's no-cookie address, which sets nothing on
// the reader until they press play, and it never starts by itself. The frame can only ever point at
// that one address with a checked id: no other frame can come out of a reply.
function Video({ id, tall, title }: { id: string; tall: boolean; title: string }) {
  return (
    <iframe
      src={`https://www.youtube-nocookie.com/embed/${id}`}
      title={title}
      loading="lazy"
      allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      allowFullScreen
      referrerPolicy="strict-origin-when-cross-origin"
      sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"
      className={`block w-full rounded-2xl border-0 bg-abyss ring-1 ring-sky/20 ${tall ? 'aspect-[9/16] max-w-[300px]' : 'aspect-video'}`}
    />
  )
}

// The words of a piece of the page, without its markup.
const words = (node: ElementContent): string => (node.type === 'text' ? node.value : node.type === 'element' ? node.children.map(words).join('') : '')

// Keep links usable even when embedding is disabled. A citation and a named link
// to the same video in one paragraph share a player. Tight lists have no paragraph.
function players(children: ElementContent[] = []) {
  const videos = new Map<string, { id: string; tall: boolean; title: string }>()
  function visit(node: ElementContent) {
    if (node.type !== 'element') return
    if (node.tagName === 'a') {
      const video = youtube(String(node.properties.href ?? ''))
      if (!video || videos.has(video.id)) return
      const label = words(node).trim()
      const title = !label || /^(https?:\/\/|W\d+$)/i.test(label) ? 'YouTube video' : label
      videos.set(video.id, { ...video, title })
    } else if (['strong', 'em', 'del'].includes(node.tagName)) node.children.forEach(visit)
  }
  children.forEach(visit)
  return [...videos.values()].map(video => <Video key={video.id} {...video} />)
}

// Wraps each word of a reply that is arriving in its own span, so a word fades in as it lands and the
// text grows smoothly instead of jumping. Code is left whole. Words already on screen keep their
// spans from one chunk to the next, so only the new ones fade.
function fadeWords() {
  const walk = (node: { children: ElementContent[] }) => {
    node.children = node.children.flatMap((child): ElementContent[] => {
      if (child.type === 'element' && (child.tagName === 'code' || child.tagName === 'pre')) return [child]
      const className = child.type === 'element' ? child.properties?.className : undefined
      const classes = Array.isArray(className) ? className.join(' ') : String(className ?? '')
      if (child.type === 'element' && (/\bkatex/.test(classes) || child.tagName === 'math')) return [child]
      // A mark fades in whole, as a word does. A figure rises into place, as a card does.
      if (child.type === 'element' && child.tagName.startsWith('ops-')) return [{ ...child, properties: { ...child.properties, className: [child.tagName === 'ops-figure' ? 'animate-rise' : 'animate-word'] } }]
      if (child.type === 'element') walk(child)
      if (child.type !== 'text') return [child]
      return child.value
        .split(/(\s+)/)
        .filter(Boolean)
        .map((piece) => (piece.trim() ? { type: 'element', tagName: 'span', properties: { className: ['animate-word'] }, children: [{ type: 'text', value: piece }] } : { type: 'text', value: piece }))
    })
  }
  return (tree: Root) => walk(tree as { children: ElementContent[] })
}

const HEADING = 'mt-2 font-bold tracking-[-0.02em] text-balance text-ice first:mt-0'
const LIST = 'grid gap-1.5 pl-5 [&_ol]:mt-1.5 [&_ul]:mt-1.5'
const LINK = 'font-semibold text-sky underline decoration-sky/40 underline-offset-2 transition-colors duration-150 hover:text-ice'

// What each piece of Markdown looks like in a reply. A <br> is a line break, and any other raw HTML is
// shown as the text it is. Pictures load from plain https addresses only. Links go to web or mail
// addresses only. The one frame a reply can produce is a YouTube video from YouTube's no-cookie
// address. The Academy's own marks and figures (`:function[Ni]`, `::axis[Ni,Se]`) are drawn by
// `notationComponents`.
const COMPONENTS = {
  ...notationComponents,
  h1: ({ children }) => <h3 className={`${HEADING} text-[1.3125rem]/[1.3]`}>{children}</h3>,
  h2: ({ children }) => <h3 className={`${HEADING} text-[1.3125rem]/[1.3]`}>{children}</h3>,
  h3: ({ children }) => <h4 className={`${HEADING} text-lg/[1.35]`}>{children}</h4>,
  h4: ({ children }) => <h5 className={`${HEADING} text-[16.5px]/7`}>{children}</h5>,
  h5: ({ children }) => <h5 className={`${HEADING} text-[16.5px]/7`}>{children}</h5>,
  h6: ({ children }) => <h5 className={`${HEADING} text-[16.5px]/7`}>{children}</h5>,
  p: ({ children, node }) => <><p>{children}</p>{players(node?.children)}</>,
  ul: ({ children }) => <ul className={`${LIST} list-disc marker:text-sky/70`}>{children}</ul>,
  ol: ({ children, start }) => (
    <ol start={start} className={`${LIST} list-decimal marker:font-semibold marker:text-haze marker:tabular-nums`}>
      {children}
    </ol>
  ),
  li: ({ children, node }) => <li className="pl-1">{children}{players(node?.children)}</li>,
  strong: ({ children }) => <strong className="font-bold text-ice">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  del: ({ children }) => <del className="text-mist line-through">{children}</del>,
  a: ({ href, children }) =>
    href ? (
      <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>
        {children}
      </a>
    ) : (
      <span>{children}</span>
    ),
  // A picture is loaded only from a plain https address. Any other is not fetched, and its
  // description stands in for it.
  img: ({ src, alt }) => <Picture src={typeof src === 'string' ? src : undefined} alt={alt} />,
  blockquote: ({ children }) => <blockquote className="grid gap-2 border-l-2 border-sky/40 pl-4 text-mist">{children}</blockquote>,
  hr: () => <hr className="border-sky/15" />,
  code: ({ children }) => <code className="rounded-md bg-sky/10 px-1.5 py-0.5 font-mono text-[0.875em] inset-ring inset-ring-sky/15">{children}</code>,
  // Long lines of code scroll inside their own box, so the page never scrolls sideways.
  pre: ({ children }) => (
    <pre tabIndex={0} className="overflow-x-auto rounded-2xl bg-abyss/60 p-4 font-mono text-[13.5px]/6 [overflow-wrap:normal] whitespace-pre inset-ring inset-ring-sky/15 [scrollbar-width:thin] [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-[1em] [&_code]:inset-ring-0">
      {children}
    </pre>
  ),
  // A wide table scrolls inside its own frame too.
  table: ({ children }) => (
    <div tabIndex={0} className="overflow-x-auto rounded-2xl inset-ring inset-ring-sky/15 [scrollbar-width:thin]">
      <table className="w-full border-collapse text-left text-[15px]/6 [overflow-wrap:normal]">{children}</table>
    </div>
  ),
  th: ({ children, style }) => (
    <th style={style} className="bg-sky/8 px-3.5 py-2 font-semibold whitespace-nowrap text-ice">
      {children}
    </th>
  ),
  // Symbols on lines of their own stack closely here, so in a cell with a break each keeps some room.
  td: ({ children, style }) => (
    <td style={style} className="border-t border-sky/12 px-3.5 py-2 align-top has-[br]:[&_[role=img]]:my-[3px]">
      {children}
    </td>
  ),
} as Components

// A reply's words, written in Markdown: headings, lists, emphasis, links, quotes, tables and code,
// with the Academy's marks and figures among them. A mark still arriving is left out until it is whole.
// `streaming` is true while the reply is still arriving. `live` is true for a reply that arrived
// while the reader was here: its words fade in. A reply read back from history is simply there.
export const Markdown = memo(function Markdown({ text, live = false, streaming = false }: { text: string; live?: boolean; streaming?: boolean }) {
  return (
    <div data-live-reply={live || undefined} className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3.5 text-[16.5px]/7 [overflow-wrap:anywhere]">
      <ReactMarkdown remarkPlugins={[remarkGfm, remarkMath, lineBreaks, notation]} rehypePlugins={live ? [rehypeKatex, fadeWords] : [rehypeKatex]} components={COMPONENTS} urlTransform={safe}>
        {streaming ? settle(hold(text.replace(HALF_BREAK, ''))) : text}
      </ReactMarkdown>
    </div>
  )
})
