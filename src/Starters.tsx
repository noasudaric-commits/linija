import { plural } from './croatian'
import { starters, type Starter } from './starters.ts'

export default function Starters({ side, onAdd }: { side: 'w' | 'b'; onAdd: (starter: Starter) => void }) {
  return (
    <div className="starters">
      {starters.filter((s) => s.side === side).map((s) => (
        <button type="button" className="row" key={s.name} onClick={() => onAdd(s)}>
          <span className="san"><b>{s.name}</b><small>{s.about}</small></span><span>{plural(s.lines.length, 'linija', 'linije', 'linija')}</span>
        </button>
      ))}
    </div>
  )
}
