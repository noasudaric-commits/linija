import { progress, type Cards } from './schedule'
import type { Repertoire } from './repertoireStorage'
import { continuations, hasPath } from './variations'

type Props = { repertoire: Repertoire; side: 'w' | 'b'; cards: Cards; now: number; onTrain: (path: string[]) => void }

export default function Progress({ repertoire, side, cards, now, onTrain }: Props) {
  const { variations, chapters = [] } = repertoire
  const rows = [{ name: 'Cijeli repertoar', path: [] as string[] }, ...chapters.filter((c) => hasPath(variations, c.path))]
    .map((row) => ({ ...row, ...progress(continuations(variations, row.path), row.path, side, cards, now) }))
  if (!rows[0].total) return null

  return (
    <div className="progress">
      {rows.map((row, i) => (
        <button type="button" key={i} onClick={() => onTrain(row.path)}>
          <span><b>{row.name}</b><small>{row.due ? `${row.due} za vježbu` : 'sve ponovljeno ✓'}</small></span>
          <span className="meter"><i style={{ width: `${(100 * row.learned) / (row.total || 1)}%` }} /></span>
          <small>Naučeno {row.learned} od {row.total}</small>
        </button>
      ))}
    </div>
  )
}
