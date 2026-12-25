import type { Evaluation } from './engine'
import { games, percent, type Stats } from './explorer.ts'
import { expected } from './gamereview.ts'
import LineMoves from './LineMoves.tsx'
import type { Peek } from './peek.ts'
import { plural } from './plural.ts'
import ScorePill from './ScorePill.tsx'

type Props = { fen: string; side: 'w' | 'b'; best?: Evaluation; lines: { cp: number; line: string[] }[]; stats?: Stats; band: string; onPeek: (peek: Peek | null) => void; onPlay: (line: string[]) => void }

const share = (stats: Stats | undefined, san: string) => {
  const move = stats?.moves.find((m) => m.san === san)
  return move && stats ? `${percent(games(move), games(stats)) || '<1'}%` : '–'
}

/** Samo podaci o poziciji, bez preporuka: ocjena, izgled za pobjedu, statistika i pet najboljih linija kao u analizi. */
export default function Unassisted({ fen, side, best, lines, stats, band, onPeek, onPlay }: Props) {
  const turn = fen.split(' ')[1]
  const white = best ? (turn === 'w' ? best.cp : -best.cp) : 0
  const chance = expected(side === 'w' ? white : -white)
  const n = stats ? games(stats) : 0
  return (
    <section className="data" aria-label="Position data">
      <dl className="facts">
        <div><dt>Eval</dt><dd>{best ? <ScorePill cp={white} /> : '…'}</dd></div>
        <div><dt>{side === 'w' ? 'White' : 'Black'} win%</dt><dd>{best ? `${Math.round(chance * 100)}%` : '…'}</dd></div>
        <div><dt>{band}</dt><dd>{stats ? n.toLocaleString('en-GB') : '…'}</dd></div>
      </dl>
      {stats && n > 0 && <div className="results"><span className="bar">{[stats.white, stats.draws, stats.black].map((x, i) => <i key={i} style={{ width: `${(100 * x) / n}%` }} />)}</span>
        <small><span>White won {percent(stats.white, n)}%</span><span>Draw {percent(stats.draws, n)}%</span><span>Black won {percent(stats.black, n)}%</span></small></div>}
      {stats && !n && <p className="saved">{band}: nobody has reached this position.</p>}
      <div className="five" role="group" aria-label="Five best lines">
        <div className="five-head"><span>{best ? `${best.name}, depth ${best.depth}` : 'Stockfish is calculating…'}</span><span>{band === 'Master games' ? 'Masters' : 'Played'}</span></div>
        {lines.map(({ cp, line }) => <div className="five-row" key={line[0]}><ScorePill cp={cp} /><LineMoves on={fen} from={fen} line={line} onPeek={onPeek} onPlay={onPlay} /><span title={`${line[0]} was played in ${share(stats, line[0])} of ${plural(n, 'game', 'games')}`}>{share(stats, line[0])}</span></div>)}
      </div>
    </section>
  )
}
