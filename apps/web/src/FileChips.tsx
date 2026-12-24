import type { ReactNode } from 'react'

import { fileUrl, kindOf, sizeLabel, typeLabel } from './attachments'
import type { Attachment } from './attachments'
import { AudioPlayer } from './AudioPlayer'
import { Icon } from './ui'

const CHIP = 'flex h-14 max-w-full min-w-0 items-center gap-2.5 rounded-2xl bg-sky/8 pr-3 pl-2 text-left text-[13px]/5 font-medium text-mist inset-ring inset-ring-sky/20'
const TILE = 'grid size-10 shrink-0 place-items-center overflow-hidden rounded-[11px] bg-sky/12 text-sky'

export const describe = (file: Attachment) => typeLabel(file) + (file.size ? ' · ' + sizeLabel(file.size) : '')

export function Tile({ file, src }: { file: Attachment; src?: string }) {
  if (kindOf(file.mediaType) === 'image' && src) return <img src={src} alt="" className={`${TILE} object-cover`} />
  return (
    <span aria-hidden="true" className={TILE}>
      <Icon name={({ image: 'image', pdf: 'pdf', audio: 'audio', text: 'file' } as const)[kindOf(file.mediaType)]} />
    </span>
  )
}

const words = (file: Attachment, note: ReactNode = describe(file)) => (
  <span className="grid min-w-0 flex-1">
    <span className="truncate" title={file.name}>{file.name}</span>
    <span className="truncate text-xs/4 text-haze">{note}</span>
  </span>
)

// Where a file can be shown from. A turn saved before files were kept has nowhere.
export const sourceOf = (file: Attachment) => file.preview ?? (file.path && fileUrl(file.path))
// Where a link to it goes. The copy this page holds is for showing. Opened on its own it would run as a
// page of ours if it is HTML, where the stored copy is always served as plain text.
export const linkOf = (file: Attachment) => (file.path && file.preview?.startsWith('blob:') ? fileUrl(file.path) : sourceOf(file))

// One file as it is kept: a picture shows itself, a recording plays, and the rest open. `size` is how
// wide it is, for a row that sets that itself.
export function FileChip({ file, size, children }: { file: Attachment; size?: string; children?: ReactNode }) {
  const src = sourceOf(file)
  if (src && kindOf(file.mediaType) === 'audio')
    return (
      <li className={`${CHIP} ${size ?? 'w-[272px]'}`}>
        <AudioPlayer src={src} name={file.name} label={describe(file)} />
        {children}
      </li>
    )
  const inside = <><Tile file={file} src={src} />{words(file)}</>
  return (
    <li className={`${CHIP} ${size ?? 'w-fit min-w-[132px] sm:max-w-[232px]'} ${src ? 'transition-colors duration-150 hover:bg-sky/15' : ''}`}>
      {src ? (
        <a href={linkOf(file)} target="_blank" rel="noreferrer" aria-label={`Open ${file.name}`} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[11px]">{inside}</a>
      ) : inside}
      {children}
    </li>
  )
}

// A file on its way to storage. The ring fills as it goes.
export function UploadChip({ file, progress, children }: { file: Attachment; progress: number; children?: ReactNode }) {
  const percent = Math.round(progress * 100)
  return (
    <li className={`${CHIP} w-[212px]`}>
      <span role="progressbar" aria-label={`Uploading ${file.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className={`${TILE} relative`}>
        {kindOf(file.mediaType) === 'image' && file.preview && <img src={file.preview} alt="" className="col-start-1 row-start-1 size-10 object-cover opacity-35" />}
        <svg viewBox="0 0 36 36" aria-hidden="true" className="col-start-1 row-start-1 size-7 -rotate-90 fill-none" strokeWidth="3.5" strokeLinecap="round">
          <circle cx="18" cy="18" r="15" className="stroke-sky/25" />
          <circle cx="18" cy="18" r="15" pathLength="100" strokeDasharray={`${Math.max(percent, 3)} 100`} className="stroke-ice transition-[stroke-dasharray] duration-240 ease-strong" />
        </svg>
      </span>
      {words(file, <span className="tabular-nums">Uploading {percent}%</span>)}
      {children}
    </li>
  )
}

export function FileList({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <ul aria-label="Attached files" className={`flex min-w-0 flex-wrap gap-2 ${className}`}>{children}</ul>
}
