import { useEffect, useRef } from 'react'
import { peekable, start, type Peek } from './peek.ts'

import type { Mark } from './marks.ts'

const keyOf = (path: string[], ply: number) => path.slice(0, ply + 1).join(' ')

type Props = { path: string[]; at: number; /** 1 kad prvi potez vuče crni */ black?: 0 | 1; marks?: Record<string, Mark>; notes?: Record<string, string>; onOpen?: (path: string[]) => void; /** Pozicija na ploči i početak linije, za pregled prijelazom. */ on: string; from?: string; onPeek: (peek: Peek | null) => void }

/** Odigrani potezi kao obična šahovska notacija; potezi nakon trenutne pozicije su prigušeni. */
export default function MoveText({ path, at, black = 0, marks = {}, notes = {}, onOpen, on, from = start, onPeek }: Props) {
  const box = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const current = box.current?.querySelector<HTMLElement>('[aria-current]')
    if (!box.current) return
    // Bez označenog poteza prikazuje se kraj linije.
    box.current.scrollTop = current ? current.offsetTop - box.current.clientHeight / 2 : at ? box.current.scrollHeight : 0
    box.current.scrollLeft = current ? current.offsetLeft - box.current.clientWidth / 2 : at ? box.current.scrollWidth : 0
  }, [at, path.length])
  if (!path.length) return null
  return (
    <ol className="movetext" ref={box} aria-label="Current line">
      {Array.from({ length: Math.ceil((path.length + black) / 2) }, (_, i) => (
        <li key={i}><span>{i + 1}.{black > i && '..'}</span>{[2 * i - black, 2 * i + 1 - black].filter((ply) => ply >= 0 && ply < path.length).map((ply) => (
          <button key={ply} type="button" aria-disabled={!onOpen || undefined} {...peekable(() => onPeek({ on, from, line: path.slice(0, ply + 1) }), () => onPeek(null))} data-later={ply >= at || undefined} aria-current={ply === at - 1 ? 'step' : undefined} onClick={() => onOpen?.(path.slice(0, ply + 1))}>{path[ply]}{marks[keyOf(path, ply)] && <i data-mark={marks[keyOf(path, ply)]}>{marks[keyOf(path, ply)]}</i>}{notes[keyOf(path, ply)] && <span className="noted" role="img" aria-label="has a comment" title={notes[keyOf(path, ply)]} />}</button>
        ))}</li>
      ))}
    </ol>
  )
}
