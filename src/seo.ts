export const site = 'https://personality-academy.com'
export const unlisted = 'noindex, nofollow, noarchive, nosnippet'
export const privateHeaders = {
  'X-Robots-Tag': unlisted,
  'Cache-Control': 'private, no-store',
  'Referrer-Policy': 'no-referrer',
}

export function previewMeta(share?: { id: string; title: string }) {
  const title = share ? share.title + ' | Personality Academy' : 'Personality Academy | Personality Theory Made Simple'
  const description = share
    ? 'Read a shared conversation about Objective Personality on Personality Academy.'
    : 'Learn Objective Personality in chat. Explore the 512 types, compare real people and see how traits vary across the spectrum.'
  const image = site + '/og/' + (share?.id ?? 'home') + '.png'
  return [
    { title },
    { name: 'description', content: description },
    { property: 'og:site_name', content: 'Personality Academy' },
    { property: 'og:type', content: 'website' },
    { property: 'og:title', content: title },
    { property: 'og:description', content: description },
    { property: 'og:url', content: site + (share ? '/share/' + share.id : '/') },
    { property: 'og:image', content: image },
    { property: 'og:image:type', content: 'image/png' },
    { property: 'og:image:width', content: '1200' },
    { property: 'og:image:height', content: '630' },
    { property: 'og:image:alt', content: title },
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: title },
    { name: 'twitter:description', content: description },
    { name: 'twitter:image', content: image },
    { name: 'twitter:image:alt', content: title },
  ]
}
