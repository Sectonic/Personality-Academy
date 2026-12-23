// This marker can only position an already validated visual. It cannot run a query.
export const visualMarker = '<!--visual-->'

export function replyBlocks(text: string, streaming: boolean) {
  const blocks: string[][] = [[]]
  let fence = ''
  const lines = text.split('\n')
  for (const [index, line] of lines.entries()) {
    const trimmed = line.trim()
    if (fence) {
      if (trimmed.startsWith(fence) && /^(`+|~+)$/.test(trimmed)) fence = ''
    } else if (trimmed === visualMarker) {
      blocks.push([])
      continue
    } else if (streaming && index === lines.length - 1 && trimmed && visualMarker.startsWith(trimmed)) {
      break
    } else {
      fence = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1] ?? ''
    }
    blocks[blocks.length - 1].push(line)
  }
  return blocks.map((lines) => lines.join('\n'))
}

// Where the assistant writes one of these, the app draws a button. Like the visual marker they carry
// nothing, so all they can do is offer. Whether the button suits the reader is decided when it is drawn.
export const typeMarker = '<!--put-in-type-->'
export const accountMarker = '<!--create-account-->'
export const discordMarker = '<!--connect-discord-->'
const offers = { type: typeMarker, account: accountMarker, discord: discordMarker } as const
export type Offer = keyof typeof offers
const kinds = Object.keys(offers) as Offer[]

// Holds back an offer that is still arriving, so no part of it shows.
export function holdOffer(text: string) {
  const at = text.lastIndexOf('<')
  const tail = at < 0 ? '' : text.slice(at)
  return tail && kinds.some((kind) => tail.length < offers[kind].length && offers[kind].startsWith(tail)) ? text.slice(0, at) : text
}

export type Piece = { text: string } | { offer: Offer }

// Each block of a reply as words and the offers between them. `allowed` is what this reader can act on.
// An offer is drawn once in a reply, and every other marker is taken out.
export function withOffers(blocks: readonly string[], allowed: Record<Offer, boolean>): Piece[][] {
  const left = new Set(kinds.filter((kind) => allowed[kind]))
  return blocks.map((block) => {
    const pieces: Piece[] = [{ text: '' }]
    for (let rest = block; rest; ) {
      const next = kinds
        .map((kind) => ({ kind, at: rest.indexOf(offers[kind]) }))
        .filter(({ at }) => at >= 0)
        .sort((a, b) => a.at - b.at)[0]
      const words = next ? rest.slice(0, next.at) : rest
      const last = pieces.at(-1)!
      if ('text' in last) last.text += words
      else pieces.push({ text: words })
      if (!next) break
      if (left.delete(next.kind)) pieces.push({ offer: next.kind })
      rest = rest.slice(next.at + offers[next.kind].length)
    }
    return pieces
  })
}

// The reply as it reads, without anything only the app understands.
export const withoutMarkers = (text: string) => [visualMarker, ...Object.values(offers)].reduce((words, marker) => words.replaceAll(marker, ''), text)
