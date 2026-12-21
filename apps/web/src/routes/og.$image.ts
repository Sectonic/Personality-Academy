import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { db } from '../server/db'
import { privateHeaders } from '../seo'

export const Route = createFileRoute('/og/$image')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const headers = new Headers({ ...privateHeaders, 'Content-Type': 'image/png' })
        let title: string | undefined
        if (params.image === 'home.png') {
          headers.set('Cache-Control', 'public, max-age=86400')
        } else {
          const id = params.image.endsWith('.png') ? params.image.slice(0, -4) : ''
          if (!z.uuid().safeParse(id).success) return new Response(null, { status: 404, headers })
          const sql = db()
          const [row] = await sql`select title from chat_share where id=${id}`
          if (!row) return new Response(null, { status: 404, headers })
          title = row.title
        }
        const { render } = await import('../server/render.server')
        return new Response(await render(title), { headers })
      },
    },
  },
})
