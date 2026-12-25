import { useState } from 'react'
import { branches, goals, type analyseCoverage } from './coverage.ts'
import { plural } from './plural.ts'
import { Chess } from 'chess.js'
import { peekable, start, type Peek } from './peek.ts'
import { epd } from './explorer.ts'
import { moveText } from './lines.ts'
import { openings } from './openings'
import type { Variations } from './variations'

type Props = { on: string; onPeek: (peek: Peek | null) => void; 
  variations: Variations; side: 'w' | 'b'; report: ReturnType<typeof analyseCoverage>; goal: number
  onGoal: (goal: number) => void; onOpen: (path: string[]) => void
}

const nameOf = (path: string[]) => { const game = new Chess(); let name = ''; for (const san of path) { game.move(san); name = openings[epd(game.fen())] ?? name } return name }

export default function Coverage({ variations, side, report, goal, onGoal, onOpen, on, onPeek }: Props) {
  const [all, setAll] = useState(false)
  const { done, unknown, gaps } = report
  if (!Object.keys(variations).length) return null
  const shown = all ? gaps : gaps.slice(0, 5)

  return (
    <div className="coverage">
      <span><b>Repertoire coverage</b><b>{unknown ? 'at least ' : ''}{Math.floor(done * 100)}%</b></span>
      <span className="meter"><i style={{ width: `${done * 100}%` }} /></span>
      <label>Goal: an answer to everything you meet at least once in <select value={goal} onChange={(e) => onGoal(Number(e.target.value))}>
        {goals.map((n) => <option key={n} value={n}>{n}</option>)}
      </select> games</label>
      {unknown > 0 && <small>Statistics are missing for {plural(unknown, 'position', 'positions')}. Download them below.</small>}
      {!unknown && !gaps.length && <p><b>Goal reached.</b> Pick a higher number to prepare deeper.</p>}
      {shown.length > 0 && <div><h3>Replies you have not covered, most common first</h3>
        {shown.map((g) => <button type="button" className="row" {...peekable(() => onPeek({ on, from: start, line: [...g.path, g.reply] }), () => onPeek(null))} key={[...g.path, g.reply].join(' ')} onClick={() => onOpen(g.path)}><span className="san"><b>{moveText([...g.path, g.reply])}</b><small>{nameOf([...g.path, g.reply])}</small></span><span>1 in {Math.round(1 / g.reach)} games</span></button>)}
        {gaps.length > shown.length && <button type="button" className="quiet" onClick={() => setAll(true)}>Show all ({gaps.length})</button>}</div>}
      <div><h3>Branches</h3>
        {branches(variations, side, report).map((b) => <button type="button" className="row" {...peekable(() => onPeek({ on, from: start, line: b.path }), () => onPeek(null))} key={b.path.join(' ')} onClick={() => onOpen(b.path)}><span className="san"><b>{moveText(b.path)}</b><small>{nameOf(b.path)}</small></span><span>{b.missing ? 'no data' : b.gaps ? `${b.gaps} to add` : '✓ Done'}</span></button>)}</div>
    </div>
  )
}
