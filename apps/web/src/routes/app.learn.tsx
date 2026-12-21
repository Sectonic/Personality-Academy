import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/app/learn')({
  head: () => ({ meta: [{ title: 'Learn' }] }),
})
