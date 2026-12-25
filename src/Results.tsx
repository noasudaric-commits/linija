import { games, small, type Result } from './explorer.ts'
import { plural } from './plural.ts'
import { shares } from './shares.ts'

const count = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })

/** Stvarni ishodi partija iz baze: pobjede bijelog, remiji i pobjede crnog, s brojem partija. */
export default function Results({ r }: { r: Result }) {
  const n = games(r)
  const [white, draw, black] = shares(r)
  const few = small(r)
  const text = `White won ${white}%, draws ${draw}%, Black won ${black}% of ${n.toLocaleString('en-GB')} ${n === 1 ? 'game' : 'games'}${few ? ' (small sample)' : ''}`
  return (
    <span className="wdl" data-few={few || undefined} role="img" aria-label={text} title={text}>
      <b>{white}</b><b>{draw}</b><b>{black}</b>
      <span>{[r.white, r.draws, r.black].map((x, i) => <i key={i} style={{ width: `${(100 * x) / n}%` }} />)}</span>
      <small>{few ? `only ${plural(n, 'game', 'games')}` : `${count.format(n)} games`}</small>
    </span>
  )
}
