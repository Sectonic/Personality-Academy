import type { ReactNode } from 'react'

import { isImage } from './attachments'
import type { Attachment } from './attachments'
import { Icon } from './ui'

// Files with a question, in the composer before it is sent and in the bubble after. A picture shows
// itself for as long as this page holds it. After a reload only its name is left, like any other file.
export function FileChips({ files, onRemove, children, className = '' }: { files: readonly Attachment[]; onRemove?: (at: number) => void; children?: ReactNode; className?: string }) {
  return (
    <ul aria-label="Attached files" className={`flex min-w-0 flex-wrap gap-2 ${className}`}>
      {files.map((file, i) => (
        <li key={i} className="flex h-12 max-w-[220px] min-w-0 items-center gap-2.5 rounded-2xl bg-sky/8 pr-3 pl-1.5 text-[13px]/5 font-medium text-mist inset-ring inset-ring-sky/20">
          {isImage(file.mediaType) && file.data ? (
            <img src={`data:${file.mediaType};base64,${file.data}`} alt="" className="size-9 shrink-0 rounded-[11px] object-cover" />
          ) : (
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-[11px] bg-sky/12 text-sky">
              <Icon name="file" />
            </span>
          )}
          <span className="min-w-0 truncate" title={file.name}>
            {file.name}
          </span>
          {onRemove && (
            <button type="button" aria-label={`Remove ${file.name}`} onClick={() => onRemove(i)} className="relative -mr-1.5 grid size-7 shrink-0 place-items-center rounded-full transition-colors duration-150 after:absolute after:-inset-2 hover:bg-sky/15 hover:text-ice">
              <Icon name="close" className="size-4" />
            </button>
          )}
        </li>
      ))}
      {children}
    </ul>
  )
}
