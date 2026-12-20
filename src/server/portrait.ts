export function portraitUrls(image: string | null, key: string | null, base = process.env.R2_PUBLIC_BASE_URL) {
  if (!image) return { photo: null }
  if (!key || !base) return { photo: 'https://static.wixstatic.com/media/' + encodeURIComponent(image) }
  const prefix = base.replace(/\/+$/, '') + '/' + key
  return { photo: prefix + '/profile.webp', cardPhoto: prefix + '/card.webp', thumbPhoto: prefix + '/thumb.webp' }
}
