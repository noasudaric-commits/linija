import { useEffect, useRef } from 'react'

/** Odigrani potezi kao obična šahovska notacija; potezi nakon trenutne pozicije su prigušeni. */
export default function MoveText({ path, at, black = 0, onOpen }: { path: string[]; at: number; /** 1 kad prvi potez vuče crni */ black?: 0 | 1; onOpen?: (path: string[]) => void }) {
  const box = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const current = box.current?.querySelector<HTMLElement>('[aria-current]')
    if (box.current) box.current.scrollTop = current ? current.offsetTop - box.current.clientHeight / 2 : 0
  }, [at, path.length])
  if (!path.length) return null
  return (
    <ol className="movetext" ref={box} aria-label="Current line">
      {Array.from({ length: Math.ceil((path.length + black) / 2) }, (_, i) => (
        <li key={i}><span>{i + 1}.{black > i && '..'}</span>{[2 * i - black, 2 * i + 1 - black].filter((ply) => ply >= 0 && ply < path.length).map((ply) => (
          <button key={ply} type="button" disabled={!onOpen} data-later={ply >= at || undefined} aria-current={ply === at - 1 ? 'step' : undefined} onClick={() => onOpen?.(path.slice(0, ply + 1))}>{path[ply]}</button>
        ))}</li>
      ))}
    </ol>
  )
}
