import { useState } from 'react'
import { Chess } from 'chess.js'
import { peekable, start, type Peek } from './peek.ts'
import { analyse } from './engine'
import { moveText } from './lines.ts'
import { positions } from './gaps'
import { continuations, hasPath, type Variations } from './variations'

type Gap = { path: string[]; move?: string }
type Props = { variations: Variations; side: 'w' | 'b'; onOpen: (path: string[]) => void; on: string; onPeek: (peek: Peek | null) => void }

export default function Gaps({ variations, side, onOpen, on, onPeek }: Props) {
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
        setStatus(`Checking ${i + 1}/${checks.length}…`)
        const game = new Chess()
        for (const san of path) game.move(san)
        const { best } = await analyse(game.fen(), 10)
        const { san } = game.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] })
        if (!covered.includes(san)) found.push({ path, move: san })
      }
      setGaps(found)
      setStatus(all.length ? `Found: ${found.length}` : 'This repertoire is empty.')
    } catch {
      setStatus('Stockfish did not start.')
    }
    setBusy(false)
  }

  // Sakrij rupe koje su u međuvremenu popunjene ili obrisane.
  const open = gaps.filter(({ path, move }) => hasPath(variations, path) &&
    (move ? !hasPath(variations, [...path, move]) : !Object.keys(continuations(variations, path)).length))

  return (
    <>
      <button type="button" disabled={busy} onClick={scan}>Check now</button>
      <p role="status">{status}</p>
      {open.map(({ path, move }) => (
        <button type="button" className="suggestion" key={[...path, move].join(' ')} {...peekable(() => onPeek({ on, from: start, line: path }), () => onPeek(null))} onClick={() => onOpen(path)}>
          {moveText(path) || 'Start'}: {move ? `no answer to ${move}` : 'your move is missing'}
        </button>
      ))}
    </>
  )
}
