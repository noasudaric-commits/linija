import { croatian, plural } from './croatian'
import { insights, kindNames, phaseNames, type GameStat } from './insights.ts'
import { openingAngle } from './puzzles'

const pawns = (n: number) => n.toFixed(2).replace('.', ',')
const date = (day: string) => { const [y, m, d] = day.split('.'); return d ? `${Number(d)}. ${Number(m)}. ${y}.` : day }

export default function Insights({ stats, onPractice }: { stats: GameStat[]; onPractice: (source: string) => void }) {
  if (!stats.length) return null
  const { phases, kinds, openings, trend, size, worst } = insights(stats)
  const row = (key: string, title: string, small: string, value: string, source: string) => (
    <button type="button" className="row" key={key} onClick={() => onPractice(source)}><span className="san"><b>{title}</b><small>{small}</small></span><span>{value}</span></button>
  )
  const top = Math.max(...trend.map((t) => t.loss), 0.01)
  return (
    <details className="report">
      <summary>Izvještaj iz {plural(stats.length, 'analizirane partije', 'analizirane partije', 'analiziranih partija')}</summary>
      {worst && <p className="lead">Najviše gubiš u {{ opening: 'otvaranju', middlegame: 'središnjici', endgame: 'završnici' }[worst.phase]}: prosječno {pawns(worst.loss)} pješaka po potezu.</p>}
      <h3>Faze partije</h3>
      {phases.map((p) => row(p.phase, phaseNames[p.phase], `${plural(p.n, 'tvoj potez', 'tvoja poteza', 'tvojih poteza')}${p.small ? ', premalen uzorak' : ''}`, p.n ? `−${pawns(p.loss)} po potezu` : '–', p.phase))}
      {kinds.length > 0 && <h3>Pogreške koje se ponavljaju</h3>}
      {kinds.map((k) => row(k.kind, kindNames[k.kind][0], kindNames[k.kind][1] === 'own' ? 'Vježbaj na svojim pozicijama' : 'Otvori zadatke za ovu vježbu', plural(k.n, 'put', 'puta', 'puta'), kindNames[k.kind][1]))}
      {openings.length > 0 && <h3>Otvaranja</h3>}
      {openings.slice(0, 8).map((o) => row(o.color + o.name, croatian(o.name), `${o.small ? 'Premalen uzorak. ' : ''}${o.color === 'w' ? 'Bijeli' : 'Crni'}, ${plural(o.n, 'partija', 'partije', 'partija')}, −${pawns(o.loss)} po potezu`, o.score === null ? '–' : `${Math.round(o.score * 100)}% bodova`, openingAngle(o.name)))}
      <h3>Kroz vrijeme</h3>
      {trend.length < 2 ? <p>Za usporedbu treba barem 10 analiziranih partija.</p> : (
        <>
          <p>Prosječan gubitak po potezu u skupinama od {size} partija; manje je bolje.</p>
          {trend.map((t, i) => <div className="trend" key={i}><small>{date(t.from)} – {date(t.to)}</small><span className="meter"><i style={{ width: `${(100 * t.loss) / top}%` }} /></span><b>{pawns(t.loss)}</b></div>)}
        </>
      )}
      <p className="why">Temelji se samo na partijama koje je Stockfish analizirao (dubina 11). Klik na redak otvara odgovarajuće zadatke.</p>
    </details>
  )
}
