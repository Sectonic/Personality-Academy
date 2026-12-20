import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/app/search')({
  head: () => ({ meta: [{ title: 'Type Search' }] }),
})
