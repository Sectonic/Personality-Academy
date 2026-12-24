import { privateHeaders, unlisted } from '../seo'
import { createFileRoute } from '@tanstack/react-router'

import { Chat } from '../chat'
import { readLayout } from '../layout-lab'
import type { Layout } from '../layout-lab'

export const Route = createFileRoute('/app')({
  validateSearch: (search): { path?: string; layout?: Layout; settings?: 'discord'; error?: string } => ({
    ...(import.meta.env.DEV && typeof search.path === 'string' && ['fieldwork', 'observatory', 'archipelago'].includes(search.path)
      && { path: search.path }),
    ...(readLayout(search.layout) && { layout: readLayout(search.layout) }),
    // Where Discord returns after connecting from Settings, with a code if it did not work.
    ...(search.settings === 'discord' && {
      settings: 'discord' as const,
      ...(typeof search.error === 'string' && { error: search.error }),
    }),
  }),
  headers: () => privateHeaders,
  head: () => ({ meta: [{ name: 'robots', content: unlisted }, { title: 'Home' }] }),
  component: Chat,
})
