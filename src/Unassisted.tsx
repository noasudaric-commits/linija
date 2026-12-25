import type { Evaluation } from './engine'
import { games, percent, small, type Stats } from './explorer.ts'
import LineMoves from './LineMoves.tsx'
import type { Peek } from './peek.ts'
import Results from './Results.tsx'
import ScorePill from './ScorePill.tsx'
import { shares } from './shares.ts'

type Props = { fen: string; best?: Evaluation; lines: { cp: number; line: string[] }[]; stats?: Stats; source: string; onPeek: (peek: Peek | null) => void; onPlay: (line: string[]) => void }

/** Samo podaci o poziciji, bez preporuka. Stockfish daje ocjenu i linije, a svi postoci su stvarni rezultati iz Lichessove baze. */
export default function Unassisted({ fen, best, lines, stats, source, onPeek, onPlay }: Props) {
  const n = stats ? games(stats) : 0
  const [white, draw, black] = stats ? shares(stats) : [0, 0, 0]
  const whiteCp = best ? (fen.split(' ')[1] === 'w' ? best.cp : -best.cp) : 0
  const moveOf = (san: string) => stats?.moves.find((m) => m.san === san)
  return (
    <section className="data" aria-label="Position data">
      <dl className="facts wide">
        <div><dt>Eval</dt><dd>{best ? <ScorePill cp={whiteCp} /> : '…'}</dd></div>
        <div><dt>White won</dt><dd>{n ? `${white}%` : stats ? '–' : '…'}</dd></div>
        <div><dt>Draw</dt><dd>{n ? `${draw}%` : stats ? '–' : '…'}</dd></div>
        <div><dt>Black won</dt><dd>{n ? `${black}%` : stats ? '–' : '…'}</dd></div>
      </dl>
      {stats && n > 0 && <div className="results"><span className="bar">{[stats.white, stats.draws, stats.black].map((x, i) => <i key={i} style={{ width: `${(100 * x) / n}%` }} />)}</span>
        <small><span>{source}</span><span>{n.toLocaleString('en-GB')} {n === 1 ? 'game' : 'games'}{small(stats) && ', small sample'}</span></small></div>}
      {stats && !n && <p className="saved">{source}: nobody has reached this position.</p>}
      <div className="five" role="group" aria-label="Five best lines">
        <div className="five-head"><span>{best ? `${best.name}, depth ${best.depth}` : 'Stockfish is calculating…'}</span><span>Played</span><span>W / D / B %</span></div>
        {lines.map(({ cp, line }) => {
          const move = moveOf(line[0])
          return <div className="five-row" key={line[0]}><ScorePill cp={cp} /><LineMoves on={fen} from={fen} line={line} onPeek={onPeek} onPlay={onPlay} /><span>{move && n ? `${percent(games(move), n) || '<1'}%` : '–'}</span>{move ? <Results r={move} /> : <small className="none">{stats ? 'no data' : '…'}</small>}</div>
        })}
      </div>
    </section>
  )
}
