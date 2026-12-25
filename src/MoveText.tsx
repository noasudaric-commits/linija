import { useEffect, useRef } from 'react'

/** Odigrani potezi kao obična šahovska notacija; potezi nakon trenutne pozicije su prigušeni. */
export default function MoveText({ path, at, onOpen }: { path: string[]; at: number; onOpen?: (path: string[]) => void }) {
  const box = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const current = box.current?.querySelector<HTMLElement>('[aria-current]')
    if (box.current) box.current.scrollTop = current ? current.offsetTop - box.current.clientHeight / 2 : 0
  }, [at, path.length])
  if (!path.length) return null
  return (
    <ol className="movetext" ref={box} aria-label="Current line">
      {Array.from({ length: Math.ceil(path.length / 2) }, (_, i) => (
        <li key={i}><span>{i + 1}.</span>{[2 * i, 2 * i + 1].filter((ply) => ply < path.length).map((ply) => (
          <button key={ply} type="button" disabled={!onOpen} data-later={ply >= at || undefined} aria-current={ply === at - 1 ? 'step' : undefined} onClick={() => onOpen?.(path.slice(0, ply + 1))}>{path[ply]}</button>
        ))}</li>
      ))}
    </ol>
  )
}
