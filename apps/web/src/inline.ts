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
