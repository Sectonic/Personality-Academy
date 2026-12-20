import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from 'react'
import { chat } from './threads'

export function useChatState() {
  const navigate = useNavigate()
  const path = useRouterState({ select: (s) => s.location.pathname })
  const raw = path.split('/')[2]
  const id = raw && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(raw) ? raw.toLowerCase() : null
  // Never write a request's selected ID into the shared server store.
  const initial = useMemo(() => ({ ...chat.getState(), activeId: id, loadingRecent: true }), [id])
  const state = useSyncExternalStore(chat.subscribe, chat.getState, () => initial)

  useLayoutEffect(() => {
    chat.selectRoute(id)
    let previous = id
    const sync = () => {
      const next = chat.getState().activeId
      if (previous === next) return
      previous = next
      if (next) void navigate({ to: '/chat/$threadId', params: { threadId: next }, resetScroll: false })
      else void navigate({ to: '/chat', replace: !!id && !chat.getState().threads.some(t => t.id === id), resetScroll: false })
    }
    sync()
    if (raw && !id) void navigate({ to: '/chat', replace: true })
    return chat.subscribe(sync)
  }, [id, raw, navigate])
  useEffect(() => void chat.refreshUsage(), [])
  return state
}
