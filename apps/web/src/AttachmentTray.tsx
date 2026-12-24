import { FileChip, FileList, UploadChip } from './FileChips'
import { Icon } from './ui'
import type { Draft } from './useAttachments'

// The files waiting in a composer. Each can be taken back, before or after it has uploaded.
export function AttachmentTray({ drafts, onRemove, className }: { drafts: readonly Draft[]; onRemove: (draft: Draft) => void; className?: string }) {
  if (!drafts.length) return null
  return (
    <FileList className={className}>
      {drafts.map((draft) => {
        const { key, file, progress } = draft
        const remove = (
          <button type="button" aria-label={`${progress === undefined ? 'Remove' : 'Cancel upload of'} ${file.name}`} onClick={() => onRemove(draft)} className="relative -mr-1.5 grid size-7 shrink-0 place-items-center rounded-full transition-colors duration-150 after:absolute after:-inset-2 hover:bg-sky/15 hover:text-ice">
            <Icon name="close" className="size-4" />
          </button>
        )
        return progress === undefined ? <FileChip key={key} file={file}>{remove}</FileChip> : <UploadChip key={key} file={file} progress={progress}>{remove}</UploadChip>
      })}
    </FileList>
  )
}
