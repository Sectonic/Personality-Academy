import { privateHeaders, unlisted } from '../seo'
import { createFileRoute } from '@tanstack/react-router'

import { Chat } from '../chat'

export const Route = createFileRoute('/chat')({
  headers: () => privateHeaders,
  head: () => ({ meta: [{ name: 'robots', content: unlisted }, { title: 'Chat | Personality Academy' }] }),
  component: Chat,
})
