import { useLayoutEffect, useRef, useState } from 'react'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/react/dialog'

import { kindOf } from './attachments'
import type { Attachment } from './attachments'
import { AudioPlayer } from './AudioPlayer'
import { FileChip, Tile, describe, linkOf, sourceOf } from './FileChips'
import { usePlaying } from './sound'
import { Icon, SheetHandle, button, sheet, sheetNow } from './ui'

const GAP = 8
const MORE = 52
// How wide a chip likes to be, and the least that still says what it is.
const widths = { file: { full: 172, least: 132, className: 'min-w-[132px] flex-[0_1_172px]' }, audio: { full: 240, least: 188, className: 'min-w-[188px] flex-[0_1_240px]' } }
const widthOf = (file: Attachment) => widths[kindOf(file.mediaType) === 'audio' && sourceOf(file) ? 'audio' : 'file']

// How many files a row this wide shows, from the first. The rest wait behind a “+N” that needs a place
// of its own. Chips keep their full width while two or more fit. They tighten, and cut their names,
// only where the row would otherwise come down to a single file.
export function fitting(files: readonly Attachment[], room: number) {
  const fits = (count: number, width: 'full' | 'least') =>
    files.slice(0, count).reduce((sum, file) => sum + widthOf(file)[width] + GAP, count < files.length ? MORE : -GAP) <= room
  if (fits(files.length, 'full')) return files.length
  let count = files.length - 1
  while (count > 1 && !fits(count, 'full')) count--
  return count < 2 && files.length > 1 && fits(2, 'least') ? 2 : Math.max(1, count)
}

// What a phone fits. Used until the row has been measured, so nothing is ever cut off.
const NARROW = 350

// The files of a question that was sent, always on one row. When some do not fit, the last place is a
// button that opens them all.
export function SentFiles({ files, queued = false }: { files: readonly Attachment[]; queued?: boolean }) {
  const row = useRef<HTMLUListElement>(null)
  const [room, setRoom] = useState(NARROW)
  useLayoutEffect(() => {
    const el = row.current!
    const measure = () => setRoom(el.clientWidth)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  // The list stays open whatever happens to the row beneath it.
  const [list, setList] = useState({ open: false, sheet: false })
  const recordings = files.filter((file) => kindOf(file.mediaType) === 'audio').flatMap((file) => sourceOf(file) ?? [])
  const playing = usePlaying(recordings)
  const count = fitting(files, room)
  const hidden = files.slice(count)
  const sounding = hidden.find((file) => playing && sourceOf(file) === playing)
  return (
    <>
      <ul ref={row} aria-label="Attached files" className={`flex w-full min-w-0 justify-end gap-2 ${queued ? 'opacity-70' : ''}`}>
        {files.slice(0, count).map((file, i) => <FileChip key={file.path ?? i} file={file} size={widthOf(file).className} />)}
        {hidden.length > 0 && (
          <li className="shrink-0">
            <button
              type="button"
              aria-haspopup="dialog"
              aria-label={`+${hidden.length}, show all ${files.length} files${sounding ? `. ${sounding.name} is playing` : ''}`}
              onClick={() => setList({ open: true, sheet: sheetNow() })}
              className="grid h-14 w-[52px] place-items-center content-center gap-1 rounded-2xl bg-sky/8 text-[15px]/5 font-semibold text-ice tabular-nums inset-ring inset-ring-sky/30 transition-[background-color,scale] duration-150 ease-strong hover:bg-sky/15 active:scale-96"
            >
              +{hidden.length}
              {sounding && <span aria-hidden="true" className="sounding text-sky"><i /><i /><i /></span>}
            </button>
          </li>
        )}
      </ul>
      <Dialog presentation={list.sheet ? 'sheet' : 'dialog'} open={list.open} onOpenChange={(open) => setList((now) => ({ ...now, open }))}>
        <DialogContent className={LIST}>
          <SheetHandle />
          <div className="flex items-center justify-between gap-4 pt-4 pr-3 pl-6 group-data-[presentation=sheet]/dialog:pt-2">
            <DialogTitle className="text-xl font-semibold">{files.length} files</DialogTitle>
            <DialogClose aria-label="Close" className={button.bare}>
              <Icon name="close" />
            </DialogClose>
          </div>
          <ul aria-label="All attached files" className="mt-2 grid min-h-0 gap-2.5 overflow-y-auto overscroll-contain px-4 pb-4 [scrollbar-width:thin] group-data-[presentation=sheet]/dialog:pb-[max(20px,env(safe-area-inset-bottom))]">
            {files.map((file, i) => <ListedFile key={file.path ?? i} file={file} />)}
          </ul>
        </DialogContent>
      </Dialog>
    </>
  )
}

const LIST = `${sheet} flex flex-col overflow-hidden bg-raised text-ice shadow-[0_40px_100px_rgb(0_0_0/0.6)] inset-ring inset-ring-sky/30 backdrop:bg-scrim card:fixed card:inset-0 card:m-auto card:h-fit card:max-h-[min(720px,calc(100dvh-40px))] card:w-[min(480px,calc(100%-40px))] card:rounded-[28px] card:transition-[opacity,scale] card:duration-240 card:ease-strong card:motion-reduce:transition-none card:data-ending-style:scale-95 card:data-ending-style:opacity-0 card:data-starting-style:scale-95 card:data-starting-style:opacity-0 sheet:pt-3`

// One file in the list: a picture large enough to look at, a recording that plays, and for each a way
// to open it and to keep it.
function ListedFile({ file }: { file: Attachment }) {
  const src = sourceOf(file)
  const kind = kindOf(file.mediaType)
  return (
    <li className="grid min-w-0 overflow-hidden rounded-[20px] bg-sky/8 text-[14px]/5 font-medium text-mist inset-ring inset-ring-sky/14">
      {src && kind === 'image' && (
        <a href={linkOf(file)} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden="true" className="grid h-[200px] place-items-center bg-abyss/40">
          <img src={src} alt="" className="h-[200px] w-full object-contain" />
        </a>
      )}
      <div className="flex min-w-0 items-center gap-3 py-2 pr-2 pl-3">
        {src && kind === 'audio' ? (
          <AudioPlayer src={src} name={file.name} label={describe(file)} roomy />
        ) : (
          <>
            {!(src && kind === 'image') && <Tile file={file} src={src} />}
            <span className="grid min-w-0 flex-1">
              <span className="truncate text-ice" title={file.name}>{file.name}</span>
              <span className="truncate text-xs/4 text-haze">{src ? describe(file) : 'No longer available'}</span>
            </span>
          </>
        )}
        {src && (
          <span className="flex shrink-0">
            {kind !== 'audio' && (
              <a href={linkOf(file)} target="_blank" rel="noreferrer" aria-label={`Open ${file.name}`} title="Open" className={button.bare}>
                <Icon name="external" />
              </a>
            )}
            <a href={linkOf(file)} download={file.name} aria-label={`Download ${file.name}`} title="Download" className={button.bare}>
              <Icon name="download" />
            </a>
          </span>
        )}
      </div>
    </li>
  )
}
