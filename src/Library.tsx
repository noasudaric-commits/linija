import { useState, type FormEvent } from 'react'
import { ask } from './dialog'
import Icon from './Icon'
import { isBlank, nameOf, removeRepertoire, renameRepertoire, repertoiresOf } from './library.ts'
import { plural } from './plural.ts'
import type { RepertoireSide, RepertoireWorkspace } from './repertoireStorage'
import { progress, type Cards } from './schedule'
import { countMoves } from './variations'

type ListProps = {
  workspace: RepertoireWorkspace; cards: Cards; now: number; training?: boolean
  onGuide?: () => void; onGames?: () => void
  onSide: (side: RepertoireSide) => void; onOpen: (index: number) => void; onCreate: (name: string) => void
}

/** Izbor boje i popis repertoara te boje; isti popis služi i za izbor treninga. */
export default function Library({ workspace, cards, now, training, onGuide, onGames, onSide, onOpen, onCreate }: ListProps) {
  const [name, setName] = useState<string | null>(null)
  const side = workspace.activeSide
  const usable = (color: RepertoireSide) => repertoiresOf(workspace, color).map((r, index) => ({ ...r, index, moves: countMoves(r.repertoire.variations) }))
    .filter((r) => (training ? r.moves > 0 : r.index > 0 || !isBlank(workspace, color)))
  const list = usable(side).sort((a, b) => a.name.localeCompare(b.name))

  function submit(event: FormEvent) {
    event.preventDefault()
    if (name?.trim()) onCreate(name.trim())
  }

  return (
    <section className="variation-panel" aria-label={training ? 'Choose a repertoire to train' : 'Repertoires'}>
      <div className="colors" role="group" aria-label="Colour">
        {(['w', 'b'] as const).map((color) => (
          <button type="button" key={color} aria-pressed={side === color} onClick={() => { setName(null); onSide(color) }}>
            <span className={`turn ${color}`} aria-hidden="true" /><span><b>{color === 'w' ? 'White' : 'Black'}</b><small>{plural(usable(color).length, 'repertoire', 'repertoires')}</small></span>
          </button>
        ))}
      </div>
      <div>
        {list.map((r) => {
          const p = progress(r.repertoire.variations, [], side, cards, now)
          return (
            <button type="button" className="row" key={r.index} onClick={() => onOpen(r.index)}>
              <span className="san"><b>{r.name}</b><small>{r.moves ? `${plural(r.moves, 'move', 'moves')}, ${Math.round((100 * p.learned) / (p.total || 1))}% learned` : 'Empty'}</small></span>
              <span>{training ? p.due ? `${p.due} due` : 'All reviewed' : 'Open'}</span>
            </button>
          )
        })}
      </div>
      {!list.length && <p>{training ? `You have no ${side === 'w' ? 'White' : 'Black'} repertoire with moves yet.` : `You have no ${side === 'w' ? 'White' : 'Black'} repertoires yet. Create your first one.`}</p>}
      {name === null ? <button type="button" className="primary big" onClick={() => setName('')}>Create repertoire</button> : (
        <form className="move-toolbar" onSubmit={submit}>
          <input autoFocus aria-label="Repertoire name" placeholder="For example: Against the Sicilian" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="primary" disabled={!name.trim()}>Create</button>
          <button type="button" onClick={() => setName(null)}>Cancel</button>
        </form>
      )}
      {name === null && onGuide && onGames && <div>
        <button type="button" className="row" onClick={onGuide}><span className="san"><b>Help me choose an opening</b><small>Three questions, then a short first lesson</small></span><span>Start</span></button>
        <button type="button" className="row" onClick={onGames}><span className="san"><b>Build from my games</b><small>The lines you already play on Lichess or Chess.com</small></span><span>Start</span></button>
      </div>}
    </section>
  )
}

type BarProps = { workspace: RepertoireWorkspace; status: string; onChange: (next: RepertoireWorkspace) => void; onClose: () => void; onTrain: () => void }

/** Zaglavlje otvorenog repertoara: zatvaranje, naziv i uređivanje. */
export function RepertoireBar({ workspace, status, onChange, onClose, onTrain }: BarProps) {
  const [name, setName] = useState<string | null>(null)
  const side = workspace.activeSide

  async function remove() {
    const count = countMoves(workspace.repertoires[side].variations)
    if (await ask(`Delete the repertoire “${nameOf(workspace, side)}” (${plural(count, 'move', 'moves')})?`, ['Delete', 'Cancel']) !== 'Delete') return
    onChange(removeRepertoire(workspace, side))
    onClose()
  }

  return (
    <div className="open-bar">
      <button type="button" className="close" onClick={onClose}><Icon name="back" />Close</button>
      {name === null ? (
        <span className="san"><b><span className={`turn ${side}`} aria-hidden="true" />{nameOf(workspace, side)}</b><small role="status">{status}</small></span>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) onChange(renameRepertoire(workspace, side, name.trim())); setName(null) }}>
          <input autoFocus aria-label="Repertoire name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="primary">Save</button>
        </form>
      )}
      <button type="button" onClick={onTrain}>Train</button>
      <details className="menu">
        <summary aria-label="Edit repertoire">⋯</summary>
        <div onClick={(e) => e.currentTarget.closest('details')?.removeAttribute('open')}>
          <button type="button" onClick={() => setName(nameOf(workspace, side))}>Rename</button>
          <button type="button" onClick={remove}>Delete</button>
        </div>
      </details>
    </div>
  )
}
