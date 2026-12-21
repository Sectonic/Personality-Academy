// The video a YouTube address points to, or null. Only YouTube's own hosts over https count, in the
// four shapes a video address takes, and only with an id that is exactly the eleven characters a
// YouTube id is. `tall` is a Short, which is upright.
export function youtube(url: string): { id: string; tall: boolean } | null {
  let at: URL
  try {
    at = new URL(url)
  } catch {
    return null
  }
  if (at.protocol !== 'https:' || at.username || at.password || at.port) return null
  const host = at.hostname.toLowerCase()
  const parts = at.pathname.split('/').filter(Boolean)
  const id =
    host === 'youtu.be' && parts.length === 1
      ? parts[0]
      : ['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(host)
        ? parts.length === 1 && parts[0] === 'watch'
          ? at.searchParams.get('v')
          : parts.length === 2 && (parts[0] === 'shorts' || parts[0] === 'embed')
            ? parts[1]
            : null
        : null
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? { id, tall: parts[0] === 'shorts' } : null
}
