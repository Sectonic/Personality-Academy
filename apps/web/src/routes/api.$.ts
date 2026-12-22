import { createFileRoute } from '@tanstack/react-router'

const missing = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'private, no-store' } })

export const Route = createFileRoute('/api/$')({
  server: {
    handlers: {
      GET: missing,
      POST: missing,
      PUT: missing,
      PATCH: missing,
      DELETE: missing,
      HEAD: missing,
      OPTIONS: missing,
    },
  },
})
