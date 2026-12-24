import type { ReactNode } from 'react'

import { fileUrl, kindOf, sizeLabel, typeLabel } from './attachments'
import type { Attachment } from './attachments'
import { AudioPlayer } from './AudioChip'
import { Icon } from './ui'

const CHIP = 'flex h-14 max-w-full min-w-0 items-center gap-2.5 rounded-2xl bg-sky/8 pr-3 pl-2 text-left text-[13px]/5 font-medium text-mist inset-ring inset-ring-sky/20'
const TILE = 'grid size-10 shrink-0 place-items-center overflow-hidden rounded-[11px] bg-sky/12 text-sky'

const describe = (file: Attachment) => typeLabel(file) + (file.size ? ' · ' + sizeLabel(file.size) : '')

function Tile({ file, src }: { file: Attachment; src?: string }) {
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

// One file as it is kept: a picture shows itself, a recording plays, and the rest open. A turn saved
// before files were kept has only a name to show.
export function FileChip({ file, children }: { file: Attachment; children?: ReactNode }) {
  const src = file.preview ?? (file.path && fileUrl(file.path))
  if (src && kindOf(file.mediaType) === 'audio')
    return (
      <li className={`${CHIP} w-[272px]`}>
        <AudioPlayer src={src} name={file.name} label={describe(file)} />
        {children}
      </li>
    )
  const inside = <><Tile file={file} src={src} />{words(file)}</>
  return (
    <li className={`${CHIP} w-fit min-w-[132px] sm:max-w-[232px] ${src ? 'transition-colors duration-150 hover:bg-sky/15' : ''}`}>
      {src ? (
        <a href={src} target="_blank" rel="noreferrer" aria-label={`Open ${file.name}`} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[11px]">{inside}</a>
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

// The files of a question that was sent.
export function FileChips({ files, className }: { files: readonly Attachment[]; className?: string }) {
  return <FileList className={className}>{files.map((file, i) => <FileChip key={file.path ?? i} file={file} />)}</FileList>
}
