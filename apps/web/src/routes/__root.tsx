import { Analytics } from '@vercel/analytics/react'
import { HeadContent, Outlet, Scripts, redirect, useRouter, useRouterState, createRootRoute } from '@tanstack/react-router'

import manrope from '@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2?url'
import geistMono from '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url'
import appCss from '../styles.css?url'
import { missingRouteAction } from '../missing'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      // Draw under the notch and home bar, where the pages add their own safe-area room, and let the
      // keyboard make the page shorter where the browser can do that itself.
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content' },
      { name: 'theme-color', content: '#0a1433' },
      { title: 'Personality Academy' },
      { name: 'description', content: 'One anonymous chat for Objective Personality. Ask about a type, compare two people, or work through a typing case.' },
    ],
    links: [
      { rel: 'preload', href: manrope, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
      { rel: 'preload', href: geistMono, as: 'font', type: 'font/woff2', crossOrigin: 'anonymous' },
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/logo.svg' },
    ],
  }),
  shellComponent: RootDocument,
  component: Outlet,
  notFoundComponent: MissingRoute,
})

function MissingRoute() {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  if (missingRouteAction(pathname) === 'not-found') return null
  throw redirect({ to: '/', replace: true })
}

function RootDocument({ children }: { children: React.ReactNode }) {
  const nonce = useRouter().options.ssr?.nonce
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        {/* The router restores scroll just after the route markup. Match it before hydration. */}
        <script nonce={nonce}>{`if (window.scrollY > 8) document.querySelector('[data-landing-nav]')?.setAttribute('data-scrolled', '')`}</script>
        <Analytics />
        <Scripts />
      </body>
    </html>
  )
}
