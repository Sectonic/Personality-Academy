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

// Where the assistant writes this, the app draws a button that opens the type picker. Like the visual
// marker it carries nothing, so all it can do is offer.
export const typeMarker = '<!--put-in-type-->'

// Holds back a type marker that is still arriving, so no part of it shows.
export function holdTypeMarker(text: string) {
  for (let n = typeMarker.length - 1; n > 0; n--) if (text.endsWith(typeMarker.slice(0, n))) return text.slice(0, -n)
  return text
}

// The words before and after the first offer in a block, or all of them when it makes none. Any
// further marker is taken out, wherever it is.
export function aroundOffer(block: string): [before: string, after?: string] {
  const [before, ...after] = block.split(typeMarker)
  return after.length ? [before, after.join('')] : [before]
}
