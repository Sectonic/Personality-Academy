import { createFileRoute } from '@tanstack/react-router'
import { typing } from '../server/typing'

const handle = ({ request }: { request: Request }) => typing(request)
export const Route = createFileRoute('/api/typing/$')({ server: { handlers: { GET: handle, POST: handle } } })
