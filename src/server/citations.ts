// Hold the incomplete token across deltas. Never expose a half-written link.
export function citationStream(question: string, sources: () => { url: string }[]) {
  const urls = new Set(question.match(/https?:\/\/[^\s<>"\])]+/gi))
  let pending = ''
  return {
    allow(url: string) {
      urls.add(url)
    },
    push(chunk: string, end = false) {
      pending += chunk
      const boundary = end ? pending.length : pending.search(/\S*$/)
      if (!boundary) return ''
      const part = pending.slice(0, boundary)
      pending = pending.slice(boundary)
      if (!/https?:|www\.|\[W\d|mailto:/i.test(part)) return part
      const links = sources()
      return part
        .replace(/(?:https?:\/\/|www\.|mailto:)[^\s<>"\]]+/gi, (raw) => {
          const url = raw.replace(/[).,;:!?*]+$/, '')
          return urls.has(url) || links.some((l) => l.url === url)
            ? raw
            : '[unverified link omitted]' + raw.slice(url.length)
        })
        .replace(/\[W(\d+)\](?:\([^)]*\))?/g, (_, n) => {
          const found = links[Number(n) - 1]
          return found ? '[W' + n + '](<' + found.url + '>)' : ''
        })
    },
  }
}
