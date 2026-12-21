import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { setResponseHeaders, setResponseStatus } from '@tanstack/react-start/server'
import { snapshot } from '../server/sharing'
import { SharedConversation, SharedUnavailable } from '../share'
import { previewMeta, privateHeaders, unlisted } from '../seo'

const loadSnapshot = createServerFn({ method: 'GET' })
  .validator((id: string) => id)
  .handler(async ({ data }) => {
    setResponseHeaders(new Headers(privateHeaders))
    const result = await snapshot(data)
    if (!result) setResponseStatus(404)
    return result
  })

export const Route = createFileRoute('/share/$shareId')({
  headers: () => privateHeaders,
  gcTime: 0,
  loader: ({ params }) => loadSnapshot({ data: params.shareId }),
  head: ({ params, loaderData }) => ({
    meta: [
      { name: 'robots', content: unlisted },
      { name: 'referrer', content: 'no-referrer' },
      ...(loaderData ? previewMeta({ id: params.shareId, title: loaderData.title })
        : [{ title: 'Link unavailable | Personality Academy' }]),
    ],
  }),
  component: SharedPage,
})

function SharedPage() {
  const data = Route.useLoaderData()
  return data ? <SharedConversation snapshot={data} /> : <SharedUnavailable />
}
