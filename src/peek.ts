import type { FocusEvent, MouseEvent, PointerEvent } from 'react'
import { Chess } from 'chess.js'

/** Privremeni prikaz: potezi `line` iz pozicije `from`, dok je na ploči pozicija `on`. Ništa se ne sprema. */
export type Peek = { on: string; from: string; line: string[] }

export const start = new Chess().fen()

export function after(fen: string, line: string[]): Chess {
  const game = new Chess(fen)
  for (const san of line) game.move(san)
  return game
}

let timer = 0
let held = false
/** Mjesto zadnjeg klika: novi red koji se pritom nađe pod mirnim mišem ne smije odmah pokazati svoj potez. */
let clicked: { x: number; y: number } | null = null
const resting = (e: PointerEvent) => clicked !== null && Math.hypot(e.clientX - clicked.x, e.clientY - clicked.y) < 4

/** Mišem se potez pokaže prelaskom, tipkovnicom fokusom, a na dodir držanjem; kratak dodir i dalje igra potez. */
export const peekable = (show: () => void, hide: () => void) => ({
  'data-peek': '',
  onPointerEnter: (e: PointerEvent) => { if (e.pointerType === 'mouse' && !resting(e)) { clicked = null; show() } },
  onPointerMove: (e: PointerEvent) => { if (e.pointerType === 'mouse' && clicked && !resting(e)) { clicked = null; show() } },
  onPointerLeave: (e: PointerEvent) => { if (e.pointerType === 'mouse') hide() },
  onPointerDown: (e: PointerEvent) => {
    held = false
    if (e.pointerType === 'mouse') return
    clearTimeout(timer)
    timer = window.setTimeout(() => { held = true; show() }, 280)
  },
  onPointerUp: () => { clearTimeout(timer); if (held) hide() },
  onPointerCancel: () => { clearTimeout(timer); hide() },
  onContextMenu: (e: MouseEvent) => { if (held) e.preventDefault() },
  onClickCapture: (e: MouseEvent) => { clicked = { x: e.clientX, y: e.clientY }; if (held) { held = false; e.preventDefault(); e.stopPropagation() } },
  onFocus: (e: FocusEvent) => { if (e.currentTarget.matches(':focus-visible')) show() },
  onBlur: hide,
})
