// The chat composer takes as much room as its message needs. Compact is one line between the icons and
// Send. Stacked gives the words the full width, with the buttons in a row beneath. Expanded is a tall
// page to write in, which only the reader opens.
export type Mode = 'compact' | 'stacked' | 'expanded'

// How much shorter than the compact line a message must get before the composer goes back to it.
export const SLACK = 24

// `width` is how wide the message is on one line. `room` is how wide the field is in the compact
// composer, whichever mode is on screen, so the answer never depends on the layout it leads to.
export type Fit = { text: string; width: number; room: number }

export function modeFor(mode: Mode, { text, width, room }: Fit): Mode {
  if (!text) return 'compact'
  if (mode === 'expanded') return mode
  if (text.includes('\n')) return 'stacked'
  // Not laid out yet, or hidden.
  if (room <= 0) return mode
  return width > (mode === 'compact' ? room : room - SLACK) ? 'stacked' : 'compact'
}

// Closing the tall page. A message that fits on the compact line by then goes straight to it.
export const collapsed = (fit: Fit): Mode => modeFor('stacked', fit)
