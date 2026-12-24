import { useState } from 'react'
import { Chess } from 'chess.js'
import { analyse } from './engine'
import type { Stats } from './explorer'
import { missingReplies, type Candidate } from './grow'
import { moveText } from './lines.ts'
import { addLines } from './train'
import { continuations, hasPath, type Variations } from './variations'

type Suggestion = Candidate & { answer: string }
type Props = { variations: Variations; side: 'w' | 'b'; statsFor: (path: string[]) => Stats | undefined; onGrow: (variations: Variations) => void }

export default function Grow({ variations, side, statsFor, onGrow }: Props) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function suggest() {
    const candidates = missingReplies(variations, side, statsFor).slice(0, 12)
    if (!candidates.length) return setStatus('Nema prijedloga. Ako još nemaš statistiku, prvo je preuzmi ili uvezi.')
    setBusy(true)
    const found: Suggestion[] = []
    try {
      for (const [i, c] of candidates.entries()) {
        setStatus(`Stockfish bira odgovor ${i + 1}/${candidates.length}…`)
        const game = new Chess()
        for (const san of [...c.path, c.reply]) game.move(san)
        if (game.isGameOver()) continue
        const { best } = await analyse(game.fen(), 14)
        const answer = game.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san
        found.push({ ...c, answer })
        setSuggestions([...found])
      }
      setStatus('Provjeri prijedloge pa ih dodaj.')
    } catch {
      setStatus('Stockfish se nije pokrenuo.')
    }
    setBusy(false)
  }

  // Ne nudi ono što je u međuvremenu dodano ili čiji je put obrisan.
  const open = suggestions.filter(({ path, reply }) => hasPath(variations, path) &&
    !(hasPath(variations, [...path, reply]) && Object.keys(continuations(variations, [...path, reply])).length))
  const add = (list: Suggestion[]) => onGrow(addLines(variations, list.map((s) => [...s.path, s.reply, s.answer].join(' '))))

  return (
    <>
      <button type="button" disabled={busy} onClick={suggest}>Predloži odgovore</button>
      <p role="status">{status}</p>
      {open.map((s) => (
        <button type="button" className="suggestion" key={[...s.path, s.reply].join(' ')} onClick={() => add([s])}>
          {moveText(s.path) || 'Početak'}: {s.reply} ({Math.round(s.share * 100)}%) → <b>{s.answer}</b>
        </button>
      ))}
      {open.length > 1 && !busy && <button type="button" className="primary" onClick={() => add(open)}>Dodaj sve ({open.length})</button>}
    </>
  )
}
