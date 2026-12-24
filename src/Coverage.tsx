import { useState } from 'react'
import { branches, goals, type analyseCoverage } from './coverage.ts'
import { croatian, plural } from './croatian'
import { Chess } from 'chess.js'
import { epd } from './explorer.ts'
import { moveText } from './lines.ts'
import { openings } from './openings'
import type { Variations } from './variations'

type Props = {
  variations: Variations; side: 'w' | 'b'; report: ReturnType<typeof analyseCoverage>; goal: number
  onGoal: (goal: number) => void; onOpen: (path: string[]) => void
}

const nameOf = (path: string[]) => { const game = new Chess(); let name = ''; for (const san of path) { game.move(san); name = openings[epd(game.fen())] ?? name } return croatian(name) }

export default function Coverage({ variations, side, report, goal, onGoal, onOpen }: Props) {
  const [all, setAll] = useState(false)
  const { done, unknown, gaps } = report
  if (!Object.keys(variations).length) return null
  const shown = all ? gaps : gaps.slice(0, 5)

  return (
    <div className="coverage">
      <span><b>Pokrivenost repertoara</b><b>{unknown ? 'najmanje ' : ''}{Math.floor(done * 100)}%</b></span>
      <span className="meter"><i style={{ width: `${done * 100}%` }} /></span>
      <label>Cilj: odgovor na sve što srećeš barem u svakoj <select value={goal} onChange={(e) => onGoal(Number(e.target.value))}>
        {goals.map((n) => <option key={n} value={n}>{n}.</option>)}
      </select> partiji</label>
      {unknown > 0 && <small>Nedostaje statistika: {plural(unknown, 'pozicija', 'pozicije', 'pozicija')}. Preuzmi je gumbom ispod.</small>}
      {!unknown && !gaps.length && <p><b>Cilj je ispunjen.</b> Za dublju pripremu odaberi veći broj.</p>}
      {shown.length > 0 && <div><h3>Rupe, od najčešće</h3>
        {shown.map((g) => <button type="button" className="row" key={[...g.path, g.reply].join(' ')} onClick={() => onOpen(g.path)}><span className="san"><b>{moveText([...g.path, g.reply])}</b><small>{nameOf([...g.path, g.reply])}</small></span><span>svaka {Math.round(1 / g.reach)}. partija</span></button>)}
        {gaps.length > shown.length && <button type="button" className="quiet" onClick={() => setAll(true)}>Prikaži sve ({gaps.length})</button>}</div>}
      <div><h3>Grane</h3>
        {branches(variations, side, report).map((b) => <button type="button" className="row" key={b.path.join(' ')} onClick={() => onOpen(b.path)}><span className="san"><b>{moveText(b.path)}</b><small>{nameOf(b.path)}</small></span><span>{b.missing ? 'nema podataka' : b.gaps ? plural(b.gaps, 'rupa', 'rupe', 'rupa') : '✓ Gotovo'}</span></button>)}</div>
    </div>
  )
}
