import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/app/chart')({
  head: () => ({ meta: [{ title: 'Type Chart' }] }),
})
