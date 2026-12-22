export function missingRouteAction(pathname: string): 'not-found' | 'redirect' {
  if (pathname === '/api' || pathname.startsWith('/api/') || pathname === '/_vercel' || pathname.startsWith('/_vercel/'))
    return 'not-found'
  return 'redirect'
}
