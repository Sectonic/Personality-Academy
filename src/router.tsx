import { createIsomorphicFn } from '@tanstack/react-start'
import { browserPolicy } from './server/security'
import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

const nonce = createIsomorphicFn().server(() => browserPolicy()).client(() => document.querySelector<HTMLScriptElement>('script[nonce]')?.nonce)

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    ssr: { nonce: nonce() },
    scrollRestoration: ({ location }) => !/^\/chat(?:\/|$)/.test(location.pathname),
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
