import { createFileRoute } from '@tanstack/react-router'

// The parent keeps the chat shell mounted while navigating between threads.
export const Route = createFileRoute('/app/$threadId')({
  head: () => ({ meta: [{ title: 'Chat' }] }),
})
