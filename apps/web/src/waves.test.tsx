import { expect, test } from 'bun:test'
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from '@tanstack/react-router'
import { renderToStaticMarkup } from 'react-dom/server'

import { Chat } from './chat'
import { SharedConversation, SharedUnavailable } from './share'

// The workspace as the server first draws it at an address.
async function workspace(address: string) {
  const root = createRootRoute()
  const app = createRoute({ getParentRoute: () => root, path: '/app', component: Chat })
  const pages = ['learn', 'search', 'chart', 'analytics', '$threadId'].map((path) => createRoute({ getParentRoute: () => app, path }))
  const router = createRouter({ routeTree: root.addChildren([app.addChildren(pages)]), history: createMemoryHistory({ initialEntries: [address] }) })
  await router.load()
  return renderToStaticMarkup(<RouterProvider router={router as never} />)
}
const waves = (html: string) => {
  const layer = html.match(/class="wave-ground[^"]*"/)?.[0]
  return !!layer && !layer.includes('opacity-0')
}

test.each(['/app', '/app/learn', '/app/search', '/app/chart', '/app/analytics'])('%s has the waves behind it', async (address) => {
  expect(waves(await workspace(address))).toBe(true)
})

test('a conversation is read on a flat ground, live or shared', async () => {
  expect(waves(await workspace('/app/11111111-2222-4333-8444-555555555555'))).toBe(false)
  expect(waves(renderToStaticMarkup(<SharedConversation snapshot={{ title: 'A chat', createdAt: '2026-12-19T10:00:00.000Z', messages: [] }} />))).toBe(false)
  expect(waves(renderToStaticMarkup(<SharedUnavailable />))).toBe(true)
})
