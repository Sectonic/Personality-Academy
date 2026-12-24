import { useEffect, useRef, useState } from 'react'
import { discard, prepare, store } from './attach'
import { fileProblems, maxFiles, mediaTypeOf } from './attachments'
import type { Attachment, MediaType } from './attachments'

// A file in the composer. It has no path until it is stored, and `progress` runs from 0 to 1 until then.
export type Draft = { key: number; file: Attachment; progress?: number }

export const advance = (drafts: readonly Draft[], key: number, progress: number) =>
  drafts.map((draft) => (draft.key === key && draft.progress !== undefined ? { ...draft, progress } : draft))

let keys = 0

// The files of one composer, from choosing them to handing them over with a question.
export function useAttachments() {
  const [drafts, setDrafts] = useState<readonly Draft[]>([])
  const [problem, setProblem] = useState('')
  const uploads = useRef(new Map<number, AbortController>())
  // Counted here, since two drops can land before the first is drawn.
  const held = useRef(0)

  // Leaving the page stops what is still on its way.
  useEffect(() => {
    const running = uploads.current
    return () => running.forEach((upload) => upload.abort())
  }, [])

  const change = (key: number, next: Partial<Draft>) => setDrafts((all) => all.map((draft) => (draft.key === key ? { ...draft, ...next } : draft)))
  // The storage client can report once more after it is done, which must not start the wait again.
  const report = (key: number, progress: number) => setDrafts((all) => advance(all, key, progress))
  const drop = (key: number) => {
    if (!uploads.current.has(key)) return
    uploads.current.delete(key)
    held.current--
    setDrafts((all) => all.filter((draft) => draft.key !== key))
  }

  async function add(source: File, key: number, signal: AbortSignal) {
    let preview: string | undefined
    try {
      const ready = await prepare(source)
      signal.throwIfAborted()
      preview = URL.createObjectURL(ready.body)
      const shown = { name: source.name.slice(-100), mediaType: ready.mediaType, size: ready.body.size, preview }
      change(key, { file: shown })
      const stored = await store(source.name, ready, signal, (progress) => report(key, progress))
      // Taken back in the moment it finished.
      if (signal.aborted) return discard(stored)
      change(key, { file: { ...shown, ...stored }, progress: undefined })
    } catch (error) {
      if (preview) URL.revokeObjectURL(preview)
      if (signal.aborted) return
      drop(key)
      setProblem(error instanceof Error ? error.message : fileProblems.read)
    }
  }

  function attach(chosen: readonly File[]) {
    const taken = chosen.slice(0, Math.max(0, maxFiles - held.current))
    setProblem(chosen.length > taken.length ? fileProblems.count : '')
    const added = taken.map((source) => ({ source, key: ++keys, upload: new AbortController() }))
    held.current += added.length
    for (const { key, upload } of added) uploads.current.set(key, upload)
    setDrafts((all) => [
      ...all,
      // Drawn at once. A type that turns out not to be allowed never gets past `prepare`.
      ...added.map(({ source, key }) => ({ key, progress: 0, file: { name: source.name, size: source.size, mediaType: mediaTypeOf(source) ?? ('text/plain' as MediaType) } })),
    ])
    for (const { source, key, upload } of added) void add(source, key, upload.signal)
  }

  return {
    drafts,
    problem,
    attach,
    uploading: drafts.some((draft) => draft.progress !== undefined),
    files: drafts.filter((draft) => draft.progress === undefined).map((draft) => draft.file),
    remove({ key, file }: Draft) {
      uploads.current.get(key)?.abort()
      drop(key)
      setProblem('')
      if (file.preview) URL.revokeObjectURL(file.preview)
      discard(file)
    },
    // After sending. The chat holds the files now, and its bubble still shows them from this page.
    clear() {
      uploads.current.clear()
      held.current = 0
      setDrafts([])
      setProblem('')
    },
  }
}
