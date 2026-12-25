import type { PointerEvent } from 'react'

// Vlastito povlačenje: miče se sama figura, bez pregledničke "sjene", i radi na dodir.
let dropped = false
export const wasDropped = () => dropped

export function startDrag(event: PointerEvent<HTMLElement>, lift: () => void, out?: () => void) {
  if (event.button !== 0) return
  const piece = event.currentTarget
  const { clientX: x, clientY: y, pointerId } = event
  let moving = false
  piece.setPointerCapture(pointerId)

  piece.onpointermove = (e) => {
    if (!moving && Math.hypot(e.clientX - x, e.clientY - y) < 5) return
    if (!moving) lift()
    moving = true
    piece.classList.add('dragging')
    piece.style.transform = `translate(${e.clientX - x}px, ${e.clientY - y}px)`
  }

  const stop = () => {
    piece.onpointermove = piece.onpointerup = piece.onpointercancel = null
    piece.classList.remove('dragging')
    piece.style.transform = ''
  }
  piece.onpointercancel = stop
  piece.onpointerup = (e) => {
    piece.style.pointerEvents = 'none'
    const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-square]')
    piece.style.pointerEvents = ''
    stop()
    if (!moving) return
    const source = piece.closest('[data-square]')
    if (!target) out?.()
    if (target && target !== source) {
      dropped = true
      target.click()
    }
    // Preglednik nakon povlačenja šalje i klik na polazno polje: preskoči ga.
    const swallow = (click: Event) => click.stopPropagation()
    window.addEventListener('click', swallow, true)
    setTimeout(() => {
      window.removeEventListener('click', swallow, true)
      dropped = false
    })
  }
}
