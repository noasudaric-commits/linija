import { plural } from './plural.ts'
import { insights, kindNames, phaseNames, type GameStat } from './insights.ts'
import { openingAngle } from './puzzles'

const pawns = (n: number) => n.toFixed(2)
const date = (day: string) => { const [y, m, d] = day.split('.'); return d ? new Date(Number(y), Number(m) - 1, Number(d)).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : day }

export default function Insights({ stats, onPractice }: { stats: GameStat[]; onPractice: (source: string) => void }) {
  if (!stats.length) return null
  const { phases, kinds, openings, trend, size, worst } = insights(stats)
  const row = (key: string, title: string, small: string, value: string, source: string) => (
    <button type="button" className="row" key={key} onClick={() => onPractice(source)}><span className="san"><b>{title}</b><small>{small}</small></span><span>{value}</span></button>
  )
  const top = Math.max(...trend.map((t) => t.loss), 0.01)
  return (
    <details className="report">
      <summary>Report from {plural(stats.length, 'analysed game', 'analysed games')}</summary>
      {worst && <p className="lead">You lose the most in the {worst.phase}: {pawns(worst.loss)} pawns per move on average.</p>}
      <h3>Game phases</h3>
      {phases.map((p) => row(p.phase, phaseNames[p.phase], `${plural(p.n, 'move of yours', 'moves of yours')}${p.small ? ', small sample' : ''}`, p.n ? `−${pawns(p.loss)} per move` : '–', p.phase))}
      {kinds.length > 0 && <h3>Recurring mistakes</h3>}
      {kinds.map((k) => row(k.kind, kindNames[k.kind][0], kindNames[k.kind][1] === 'own' ? 'Practise on your own positions' : 'Open puzzles for this', plural(k.n, 'time', 'times'), kindNames[k.kind][1]))}
      {openings.length > 0 && <h3>Openings</h3>}
      {openings.slice(0, 8).map((o) => row(o.color + o.name, o.name, `${o.small ? 'Small sample. ' : ''}${o.color === 'w' ? 'White' : 'Black'}, ${plural(o.n, 'game', 'games')}, −${pawns(o.loss)} per move`, o.score === null ? '–' : `${Math.round(o.score * 100)}% score`, openingAngle(o.name)))}
      <h3>Over time</h3>
      {trend.length < 2 ? <p>At least 10 analysed games are needed to compare.</p> : (
        <>
          <p>Average loss per move in groups of {size} games; lower is better.</p>
          {trend.map((t, i) => <div className="trend" key={i}><small>{date(t.from)} – {date(t.to)}</small><span className="meter"><i style={{ width: `${(100 * t.loss) / top}%` }} /></span><b>{pawns(t.loss)}</b></div>)}
        </>
      )}
      <p className="why">Based only on games Stockfish has analysed (depth 11). Click a row to open matching puzzles.</p>
    </details>
  )
}
