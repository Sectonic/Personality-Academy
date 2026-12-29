// An https address may hold a bracketed part, as in ?site[]=a, but not a citation key or the next link.
// A table's | ends any address, so the one after it is judged on its own.
const ADDRESS = /https:\/\/(?:[^\s<>"|[\]]|\[(?!W\d+\])[^\s<>"|[\]]*\](?!\())+|(?:http:\/\/|www\.|mailto:)[^\s<>"|\]]+/gi

// Hold the incomplete token across deltas. Never expose a half-written link.
// Any https address passes as written. Other web and mail addresses pass only if the person wrote them.
// Markdown in markdown.tsx decides which schemes become a link or a picture.
export function citationStream(question: string, sources: () => { url: string; video?: string }[]) {
  const given = new Set(question.match(/http:\/\/[^\s<>"|\])]+/gi))
  let pending = ''
  return {
    push(chunk: string, end = false) {
      pending += chunk
      const boundary = end ? pending.length : pending.search(/\S*$/)
      if (!boundary) return ''
      const part = pending.slice(0, boundary)
      pending = pending.slice(boundary)
      if (!/https?:|www\.|\[W\d|mailto:/i.test(part)) return part
      const links = sources()
      return part
        .replace(ADDRESS, (raw) => {
          const url = raw.replace(/[).,;:!?*]+$/, '')
          const rest = raw.slice(url.length)
          const video = links.find((l) => l.url === url)?.video
          if (video) return video + rest
          return /^https:/i.test(raw) || given.has(url) ? raw : '[unverified link omitted]' + rest
        })
        .replace(/\[W(\d+)\](?:\([^)]*\))?/g, (_, n) => {
          const found = links[Number(n) - 1]
          return found ? '[W' + n + '](<' + (found.video ?? found.url) + '>)' : ''
        })
    },
  }
}
