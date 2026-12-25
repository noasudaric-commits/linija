import { useMemo, useState } from 'react'
import { transpositions } from './transpose'
import Gaps from './Gaps.tsx'
import Lines from './Lines.tsx'
import Models from './Models.tsx'
import type { Peek } from './peek.ts'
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
  onPeek: (peek: Peek | null) => void
}

function exists(repertoire: Repertoire, path: string[]) {
  return path.every((san, i) => Object.hasOwn(continuations(repertoire.variations, path.slice(0, i)), san))
}

const at = (path: string[]) => { const game = new Chess(); for (const san of path) game.move(san); return game.fen() }

export default function Study({ side, active, repertoire, onChange, onTrain, onModel, onPeek }: Props) {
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
        <button type="button" data-pane="moves" key={path.join(' ')} onClick={() => onChange({ ...repertoire, history: path })}>Same position by another move order: {path.join(' ')}</button>
      ))}
      <Explorer onPeek={onPeek} active={active} onOpen={(path) => onChange({ ...repertoire, history: path })} onGrow={(variations) => onChange({ ...repertoire, variations })} history={history} variations={repertoire.variations} side={side} covered={Object.keys(node)} names={custom}
        onPlay={(san) => onChange({ ...repertoire, history: [...history, san], variations: addMove(repertoire.variations, history, san) })} />
      <div data-pane="lines">
      <Models fen={at(history)} side={side} onModel={onModel}
        onNote={(text) => onChange({ ...repertoire, notes: { ...notes, [key]: [notes[key], text].filter(Boolean).join('\n') } })} />
      <Lines on={at(history)} onPeek={onPeek} variations={repertoire.variations} onOpen={(path) => onChange({ ...repertoire, history: path })} />
      </div>
      <textarea data-pane="moves" aria-label="Note" placeholder="Note on this position (idea, plan, trap)" rows={3}
        value={notes[key] ?? ''} onChange={(e) => onChange({ ...repertoire, notes: { ...notes, [key]: e.target.value } })} />
      <div className="move-toolbar" data-pane="moves">
        <input aria-label="Your name" placeholder="Your own name for this position" value={name} onChange={(e) => setName(e.target.value)} />
        <button type="button" disabled={!name.trim() || !history.length} onClick={() => {
          onChange({ ...repertoire, chapters: [...chapters.filter((c) => c.path.join(' ') !== key), { name: name.trim(), path: history }] })
          setName('')
        }}>Save name</button>
      </div>
      <div className="tool" data-pane="tools">
        <h3>PGN</h3>
        <p>Importing adds moves and notes to the open repertoire and deletes nothing.</p>
        <div className="move-toolbar">
        <label className="file-button">Import PGN
          <input type="file" accept=".pgn,.txt" onChange={async (e) => {
            const input = e.target
            const file = input.files?.[0]
            if (!file) return
            const result = importPgn(repertoire, await file.text())
            onChange(result.repertoire)
            setStatus(result.failed ? `Imported, but ${result.failed} games could not be read to the end.` : 'PGN imported.')
            input.value = ''
          }} />
        </label>
        <button type="button" onClick={() => saveFile('linija.pgn', exportPgn(repertoire))}>Export PGN</button>
        </div>
        <p role="status">{status}</p>
      </div>
      {chapters.map((chapter, i) => exists(repertoire, chapter.path) && (
        <div className="move-toolbar" data-pane="moves" key={i}>
          <button type="button" onClick={() => onChange({ ...repertoire, history: chapter.path })}>{chapter.name}</button>
          <button type="button" onClick={() => onTrain(chapter.path)}>Train</button>
          <button type="button" aria-label={`Remove name ${chapter.name}`} onClick={() => onChange({ ...repertoire, chapters: chapters.filter((_, j) => j !== i) })}>×</button>
        </div>
      ))}
      <div className="tool" data-pane="tools">
        <h3>Check this repertoire</h3>
        <p>Finds lines without your answer and strong opponent moves you have not covered.</p>
      <Gaps on={at(history)} onPeek={onPeek} variations={repertoire.variations} side={side} onOpen={(path) => onChange({ ...repertoire, history: path })} />
      </div>
    </>
  )
}
