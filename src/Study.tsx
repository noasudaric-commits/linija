import { useMemo, useState } from 'react'
import { transpositions } from './transpose'
import Gaps from './Gaps.tsx'
import Lines from './Lines.tsx'
import Models from './Models.tsx'
import type { Model } from './models.ts'
import { Chess } from 'chess.js'
import Explorer from './Explorer.tsx'
import { saveFile } from './download'
import { exportPgn, importPgn } from './pgn'
import type { Repertoire } from './repertoireStorage'
import { addMove, continuations } from './variations'

type Props = {
  side: 'w' | 'b'
  active: boolean
  repertoire: Repertoire
  onChange: (repertoire: Repertoire) => void
  onTrain: (path: string[]) => void
  onModel: (model: Model) => void
}

function exists(repertoire: Repertoire, path: string[]) {
  return path.every((san, i) => Object.hasOwn(continuations(repertoire.variations, path.slice(0, i)), san))
}

const at = (path: string[]) => { const game = new Chess(); for (const san of path) game.move(san); return game.fen() }

export default function Study({ side, active, repertoire, onChange, onTrain, onModel }: Props) {
  const [name, setName] = useState('')
  const [status, setStatus] = useState('')
  const { history, notes = {}, chapters = [] } = repertoire
  const key = history.join(' ')
  const node = continuations(repertoire.variations, history)
  const custom = Object.fromEntries(Object.keys(node).flatMap((san) => {
    const own = chapters.find((c) => c.path.join(' ') === [...history, san].join(' '))
    return own ? [[san, own.name]] : []
  }))
  const others = useMemo(() => transpositions(repertoire.variations, key ? key.split(' ') : []), [repertoire.variations, key])

  return (
    <>
      {others.map((path) => (
        <button type="button" data-pane="moves" key={path.join(' ')} onClick={() => onChange({ ...repertoire, history: path })}>Ista pozicija i preko: {path.join(' ')}</button>
      ))}
      <Explorer active={active} onOpen={(path) => onChange({ ...repertoire, history: path })} onGrow={(variations) => onChange({ ...repertoire, variations })} history={history} variations={repertoire.variations} side={side} covered={Object.keys(node)} answered={Object.keys(node).filter((san) => Object.keys(node[san]).length)} names={custom}
        onPlay={(san) => onChange({ ...repertoire, history: [...history, san], variations: addMove(repertoire.variations, history, san) })} />
      <div data-pane="lines">
      <Models fen={at(history)} side={side} onModel={onModel}
        onNote={(text) => onChange({ ...repertoire, notes: { ...notes, [key]: [notes[key], text].filter(Boolean).join('\n') } })} />
      <Lines variations={repertoire.variations} onOpen={(path) => onChange({ ...repertoire, history: path })} />
      </div>
      <textarea data-pane="moves" aria-label="Komentar" placeholder="Komentar uz ovu poziciju (ideja, plan, zamka)" rows={3}
        value={notes[key] ?? ''} onChange={(e) => onChange({ ...repertoire, notes: { ...notes, [key]: e.target.value } })} />
      <div className="move-toolbar" data-pane="moves">
        <input aria-label="Tvoj naziv" placeholder="Tvoj naziv za ovu poziciju" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="button" disabled={!name.trim() || !history.length} onClick={() => {
          onChange({ ...repertoire, chapters: [...chapters.filter((c) => c.path.join(' ') !== key), { name: name.trim(), path: history }] })
          setName('')
        }}>Spremi naziv</button>
      </div>
      <div className="tool" data-pane="tools">
        <h3>PGN</h3>
        <p>Uvoz dodaje poteze i komentare u otvoreni repertoar, ništa ne briše.</p>
        <div className="move-toolbar">
        <label className="file-button">Uvezi PGN
          <input type="file" accept=".pgn,.txt" onChange={async (e) => {
            const input = e.target
            const file = input.files?.[0]
            if (!file) return
            const result = importPgn(repertoire, await file.text())
            onChange(result.repertoire)
            setStatus(result.failed ? `Uvezeno, ali ${result.failed} partija nije pročitana do kraja.` : 'PGN je uvezen.')
            input.value = ''
          }} />
        </label>
        <button type="button" onClick={() => saveFile('linija.pgn', exportPgn(repertoire))}>Izvezi PGN</button>
        </div>
        <p role="status">{status}</p>
      </div>
      {chapters.map((chapter, i) => exists(repertoire, chapter.path) && (
        <div className="move-toolbar" data-pane="moves" key={i}>
          <button type="button" onClick={() => onChange({ ...repertoire, history: chapter.path })}>{chapter.name}</button>
          <button type="button" onClick={() => onTrain(chapter.path)}>Vježbaj</button>
          <button type="button" aria-label={`Ukloni poglavlje ${chapter.name}`} onClick={() => onChange({ ...repertoire, chapters: chapters.filter((_, j) => j !== i) })}>×</button>
        </div>
      ))}
      <div className="tool" data-pane="tools">
        <h3>Provjera repertoara</h3>
        <p>Traži linije bez tvojeg odgovora i jake protivnikove poteze koje si preskočio.</p>
      <Gaps variations={repertoire.variations} side={side} onOpen={(path) => onChange({ ...repertoire, history: path })} />
      </div>
    </>
  )
}
