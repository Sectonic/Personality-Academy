import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { filePath, kindOf, mediaTypes } from '../attachments'
import { approveUpload, discardFile, filesReady, ownsFiles, readFile, sharesFile, uploadRequest } from '../server/files'
import { rate, readJson, slowDown } from '../server/guards'
import { networkKey, sameOriginJson } from '../server/network'
import { takeUpload, visitor } from '../server/quota'

const refuse = (error: string, status: number, headers?: Headers) => Response.json({ error }, { status, headers })
const address = z.object({ path: z.string().regex(filePath), share: z.uuid().optional() })
const read = (request: Request) => address.safeParse(Object.fromEntries(new URL(request.url).searchParams))
const missing = () => new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })

export const Route = createFileRoute('/api/files')({
  server: {
    handlers: {
      // Shows a private file to the person whose chat holds it, or to anyone reading a shared copy of that chat.
      GET: async ({ request }) => {
        const burst = await rate(networkKey(request), 'files')
        if (!burst.allowed) return slowDown(burst.seconds)
        const query = read(request)
        if (!query.success || !filesReady()) return missing()
        const { path, share } = query.data
        const headers = new Headers()
        if (!(share ? await sharesFile(share, path) : await ownsFiles(await visitor(request, headers), [path]))) return missing()
        const file = await readFile(path, { range: request.headers.get('range'), signal: request.signal })
        const type = mediaTypes.find((known) => known === file?.blob.contentType)
        if (!file?.stream || !type) return missing()
        // Text is never handed over as a page or a script, whatever it holds.
        headers.set('Content-Type', kindOf(type) === 'text' ? 'text/plain; charset=utf-8' : type)
        headers.set('X-Content-Type-Options', 'nosniff')
        headers.set('Content-Disposition', 'inline')
        headers.set('Cross-Origin-Resource-Policy', 'same-origin')
        headers.set('X-Robots-Tag', 'noindex')
        // A path is never written twice. Short, so taking back a shared link still means something.
        headers.set('Cache-Control', 'private, max-age=300')
        headers.set('Accept-Ranges', 'bytes')
        const range = file.headers.get('content-range')
        const length = file.headers.get('content-length')
        if (range) headers.set('Content-Range', range)
        // The length of a compressed answer is not the length of what comes out of it.
        if (length && !file.headers.has('content-encoding')) headers.set('Content-Length', length)
        return new Response(file.stream, { status: range ? 206 : 200, headers })
      },
      // Approves one upload. The browser then takes it to `/api/files/upload` for a storage token.
      POST: async ({ request }) => {
        if (!sameOriginJson(request)) return new Response(null, { status: 403 })
        const headers = new Headers()
        const id = await visitor(request, headers)
        const network = networkKey(request)
        const burst = await rate(network, 'upload', id)
        if (!burst.allowed) return slowDown(burst.seconds)
        if (!filesReady()) return refuse('Files can’t be uploaded on this server yet.', 503, headers)
        const file = uploadRequest.safeParse(await readJson(request))
        if (!file.success) return refuse('That file can’t be used here.', 400, headers)
        if (!(await takeUpload(network, file.data.size))) return refuse('This network has reached its daily upload limit. Try again tomorrow.', 429, headers)
        return Response.json(approveUpload(id, file.data), { headers })
      },
      DELETE: async ({ request }) => {
        const site = request.headers.get('sec-fetch-site')
        if (site && site !== 'same-origin') return new Response(null, { status: 403 })
        const burst = await rate(networkKey(request), 'files')
        if (!burst.allowed) return slowDown(burst.seconds)
        const query = read(request)
        if (!query.success) return new Response(null, { status: 400 })
        const headers = new Headers()
        await discardFile(await visitor(request, headers), query.data.path)
        return new Response(null, { status: 204, headers })
      },
    },
  },
})
