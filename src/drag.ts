import type { PointerEvent } from 'react'

// Vlastito povlačenje: miče se sama figura, bez pregledničke "sjene", i radi na dodir.
type Drop = { square: string; x: number; y: number; scale: number }
let drop: Drop | null = null
export const wasDropped = () => drop !== null
/** Gdje je figura puštena, mjereno od sredine odredišnog polja. */
export const dropPoint = () => drop

let pressed = ''
/** Pritisak je figuru već odabrao, pa klik koji slijedi ne smije poništiti odabir. */
export function justPressed(square: string) {
  const same = pressed === square
  pressed = ''
  return same
}

type Options = {
  lift: () => void
  out?: () => void
  /** Figura se odabire i diže već na pritisak, a ne tek kad se pomakne. */
  press?: boolean
  held?: boolean
}

export function startDrag(event: PointerEvent<HTMLElement>, { lift, out, press, held }: Options) {
  if (event.button !== 0) return
  const piece = event.currentTarget
  const board = piece.closest<HTMLElement>('.board')!
  const source = piece.closest<HTMLElement>('[data-square]')!
  const area = board.getBoundingClientRect()
  const size = area.width / 8
  const home = source.getBoundingClientRect()
  const { clientX, clientY, pointerId } = event
  const touch = event.pointerType === 'touch'
  const scale = touch ? 1.5 : 1.1
  let moving = false
  let over: HTMLElement | null = null
  let shift = { x: 0, y: 0 }
  pressed = press && !held ? source.dataset.square! : ''
  piece.setPointerCapture(pointerId)

  const squareAt = (x: number, y: number) => {
    const col = Math.floor((x - area.left) / size), row = Math.floor((y - area.top) / size)
    return col < 0 || row < 0 || col > 7 || row > 7 ? null : board.querySelectorAll<HTMLElement>('[data-square]')[row * 8 + col]
  }
  const mark = (square: HTMLElement | null) => {
    if (square === over) return
    delete over?.dataset.over
    if (square) square.dataset.over = ''
    over = square
  }
  // Sredina figure prati pokazivač.
  const follow = (x: number, y: number) => {
    shift = { x: x - home.left - home.width / 2, y: y - home.top - home.height / 2 }
    piece.style.translate = `${shift.x}px ${shift.y}px`
  }
  const raise = () => { piece.style.setProperty('--lift', String(scale)); piece.classList.add('dragging') }

  if (press) {
    lift()
    raise()
    // Prstom se figura miče tek kad krene povlačenje, da običan dodir ne trza.
    if (!touch) follow(clientX, clientY)
  }

  const move = (e: globalThis.PointerEvent) => {
    if (e.pointerId !== pointerId) return
    if (!moving && Math.hypot(e.clientX - clientX, e.clientY - clientY) < 4) return
    if (!moving && !press) { lift(); raise() }
    moving = true
    follow(e.clientX, e.clientY)
    mark(squareAt(e.clientX, e.clientY))
  }

  /** Figura koja nije odigrana mirno se vrati na svoje polje. */
  const settle = () => {
    piece.classList.remove('dragging')
    piece.style.translate = ''
    if (!piece.isConnected || !(shift.x || shift.y) || document.documentElement.dataset.motion === 'off') return
    piece.animate([{ translate: `${shift.x}px ${shift.y}px`, scale, zIndex: 9 }, { translate: '0 0', scale: 1, zIndex: 9 }], { duration: moving ? 180 : 100, easing: 'cubic-bezier(.4, 0, .2, 1)' })
  }
  const stop = () => {
    piece.removeEventListener('pointermove', move)
    piece.removeEventListener('pointerup', up)
    piece.removeEventListener('pointercancel', cancel)
    mark(null)
  }
  const cancel = () => { stop(); settle() }
  const up = (e: globalThis.PointerEvent) => {
    if (e.pointerId !== pointerId) return
    stop()
    if (!moving) return settle()
    const target = squareAt(e.clientX, e.clientY)
    if (!target) out?.()
    if (target && target !== source) {
      const box = target.getBoundingClientRect()
      drop = { square: target.dataset.square!, x: e.clientX - box.left - box.width / 2, y: e.clientY - box.top - box.height / 2, scale }
      target.click()
    }
    // React u međuvremenu nacrta potez; ako ga nije bilo, figura je još ovdje.
    queueMicrotask(settle)
    // Preglednik nakon povlačenja šalje i klik na polazno polje: preskoči ga.
    const swallow = (click: Event) => click.stopPropagation()
    window.addEventListener('click', swallow, true)
    setTimeout(() => {
      window.removeEventListener('click', swallow, true)
      drop = null
    })
  }
  piece.addEventListener('pointermove', move)
  piece.addEventListener('pointerup', up)
  piece.addEventListener('pointercancel', cancel)
}
