import { dropPoint } from './drag.ts'

type Squares = Record<string, string>
export type Difference = { slides: { from: string; to: string }[]; gone: { square: string; piece: string }[]; fresh: string[] }

/** Polja iz prvog dijela FEN-a: { e2: 'P', … } */
export function squares(placement: string): Squares {
  const found: Squares = {}
  placement.split('/').forEach((row, i) => {
    let file = 0
    for (const c of row) {
      if (Number(c)) file += Number(c)
      else found['abcdefgh'[file++] + (8 - i)] = c
    }
  })
  return found
}

const apart = (a: string, b: string) => Math.hypot(a.charCodeAt(0) - b.charCodeAt(0), Number(a[1]) - Number(b[1]))
const white = (piece: string) => piece === piece.toUpperCase()

/** Pješak i figura u koju se pretvorio, u oba smjera. */
function promoted(a: string, from: string, b: string, to: string) {
  const [pawn, end] = a.toLowerCase() === 'p' ? [from, to] : [to, from]
  return white(a) === white(b) && (a.toLowerCase() === 'p') !== (b.toLowerCase() === 'p')
    && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) <= 1 && (white(a) ? pawn[1] === '7' && end[1] === '8' : pawn[1] === '2' && end[1] === '1')
}

/** Što se promijenilo između dviju pozicija: tko klizi, tko nestaje, a tko se pojavljuje. */
export function difference(before: string, after: string): Difference {
  const a = squares(before), b = squares(after)
  const left = new Set(Object.keys(a).filter((s) => a[s] !== b[s]))
  const come = Object.keys(b).filter((s) => a[s] !== b[s])
  // Sasvim druga pozicija: klizanje svih figura bilo bi neuredno, pa se samo pretopi.
  if (come.length > 4 || left.size > 8) return { slides: [], gone: [], fresh: come }
  const slides: Difference['slides'] = []
  const fresh: string[] = []
  for (const to of come) {
    const near = (test: (s: string) => boolean) => [...left].filter(test).sort((x, y) => apart(x, to) - apart(y, to))[0]
    const from = near((s) => a[s] === b[to]) ?? near((s) => promoted(a[s], s, b[to], to))
    if (!from) { fresh.push(to); continue }
    left.delete(from)
    slides.push({ from, to })
  }
  return { slides, fresh, gone: [...left].map((square) => ({ square, piece: a[square] })) }
}

const names: Record<string, string> = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }

/** Pokreće figure na ploči koja već prikazuje novu poziciju. */
export function glide(board: HTMLElement, before: string, after: string, flipped: boolean) {
  if (document.documentElement.dataset.motion === 'off') return
  const { slides, gone, fresh } = difference(before, after)
  const size = board.clientWidth / 8
  if (!size) return
  const at = (square: string) => board.querySelector<HTMLElement>(`[data-square="${square}"]`)
  const drop = dropPoint()
  const flip = flipped ? -1 : 1
  let time = 200
  for (const { from, to } of slides) {
    const piece = at(to)?.querySelector('.pc:not(.ghost)')
    if (!piece) continue
    if (drop?.square === to) {
      // Puštena figura samo sjedne u sredinu polja.
      time = 110
      piece.animate([{ translate: `${drop.x}px ${drop.y}px`, scale: drop.scale, zIndex: 9 }, { translate: '0 0', scale: 1, zIndex: 9 }], { duration: 110, easing: 'ease-out' })
      continue
    }
    const x = (from.charCodeAt(0) - to.charCodeAt(0)) * flip * size
    const y = (Number(to[1]) - Number(from[1])) * flip * size
    piece.animate([{ translate: `${x}px ${y}px`, zIndex: 9 }, { translate: '0 0', zIndex: 9 }], { duration: 200, easing: 'cubic-bezier(.4, 0, .2, 1)' })
  }
  for (const { square, piece } of gone) {
    // Uzeta figura ostaje dok je druga ne pokrije, pa izblijedi.
    const ghost = document.createElement('span')
    ghost.className = `ghost pc ${names[piece.toLowerCase()]} ${white(piece) ? 'white' : 'black'}`
    ghost.style.pointerEvents = 'none'
    at(square)?.prepend(ghost)
    const fade = ghost.animate([{ opacity: 1 }, { opacity: 1, offset: 0.4 }, { opacity: 0 }], { duration: time })
    fade.onfinish = fade.oncancel = () => ghost.remove()
  }
  for (const square of fresh) at(square)?.querySelector('.pc:not(.ghost)')?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180 })
}
