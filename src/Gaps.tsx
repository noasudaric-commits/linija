import { useState } from 'react'
import { Chess } from 'chess.js'
import { analyse } from './engine'
import { moveText } from './lines.ts'
import { positions } from './gaps'
import { continuations, hasPath, type Variations } from './variations'

type Gap = { path: string[]; move?: string }
type Props = { variations: Variations; side: 'w' | 'b'; onOpen: (path: string[]) => void }

export default function Gaps({ variations, side, onOpen }: Props) {
  const [gaps, setGaps] = useState<Gap[]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function scan() {
    const all = positions(variations, side)
    const found: Gap[] = all.filter((p) => p.open).map(({ path }) => ({ path }))
    const checks = all.filter((p) => !p.open).slice(0, 60)
    setBusy(true)
    try {
      for (const [i, { path, covered }] of checks.entries()) {
        setStatus(`Provjeravam ${i + 1}/${checks.length}…`)
        const game = new Chess()
        for (const san of path) game.move(san)
        const { best } = await analyse(game.fen(), 10)
        const { san } = game.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] })
        if (!covered.includes(san)) found.push({ path, move: san })
      }
      setGaps(found)
      setStatus(all.length ? `Pronađenih rupa: ${found.length}` : 'Repertoar je prazan.')
    } catch {
      setStatus('Stockfish se nije pokrenuo.')
    }
    setBusy(false)
  }

  // Sakrij rupe koje su u međuvremenu popunjene ili obrisane.
  const open = gaps.filter(({ path, move }) => hasPath(variations, path) &&
    (move ? !hasPath(variations, [...path, move]) : !Object.keys(continuations(variations, path)).length))

  return (
    <>
      <button type="button" disabled={busy} onClick={scan}>Pronađi rupe</button>
      <p role="status">{status}</p>
      {open.map(({ path, move }) => (
        <button type="button" className="suggestion" key={[...path, move].join(' ')} onClick={() => onOpen(path)}>
          {moveText(path) || 'Početak'}: {move ? `nemaš odgovor na ${move}` : 'nema tvog poteza'}
        </button>
      ))}
    </>
  )
}
