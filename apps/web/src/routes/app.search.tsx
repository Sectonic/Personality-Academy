import { createFileRoute } from '@tanstack/react-router'

import { readPlace } from '../search-filter'

export const Route = createFileRoute('/app/search')({
  validateSearch: readPlace,
  head: () => ({ meta: [{ title: 'Type Search' }] }),
})
