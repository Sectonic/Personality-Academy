import { privateHeaders, unlisted } from '../seo'
import { createFileRoute } from '@tanstack/react-router'

import { Chat } from '../chat'

export const Route = createFileRoute('/app')({
  validateSearch: (search): { path?: string } =>
    import.meta.env.DEV && typeof search.path === 'string' && ['fieldwork', 'observatory', 'archipelago'].includes(search.path)
      ? { path: search.path }
      : {},
  headers: () => privateHeaders,
  head: () => ({ meta: [{ name: 'robots', content: unlisted }, { title: 'Home' }] }),
  component: Chat,
})
