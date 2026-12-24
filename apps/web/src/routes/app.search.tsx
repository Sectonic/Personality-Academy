import { createFileRoute } from '@tanstack/react-router'

import { readPlace } from '../type-query'

export const Route = createFileRoute('/app/search')({
  validateSearch: readPlace,
  head: () => ({ meta: [{ title: 'Type Search' }] }),
})
