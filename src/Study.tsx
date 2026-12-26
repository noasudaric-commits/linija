import { useMemo, useState } from 'react'
import { transpositions } from './transpose'
import Gaps from './Gaps.tsx'
import Lines from './Lines.tsx'
import Branches from './Branches.tsx'
import Annotate from './Annotate.tsx'
import { moveText } from './lines.ts'
import type { Evaluation } from './engine'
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
  /** `only` vježba jednu liniju do kraja. */
  onTrain: (path: string[], only?: string[]) => void
  /** Otvara put i zaboravlja prijašnju granu; s nazivom (može biti prazan) od njega počinje nova linija. */
  onLine: (path: string[], draft?: string) => void
  draft: boolean
  line: string[]
  assisted: boolean
  counting: boolean
  onAssisted: (next: boolean) => void
  best?: Evaluation
  bestLines: { cp: number; line: string[] }[]
  onPlayLine: (line: string[]) => void
  onModel: (model: Model) => void
  onPeek: (peek: Peek | null) => void
}

const at = (path: string[]) => { const game = new Chess(); for (const san of path) game.move(san); return game.fen() }

export default function Study({ side, active, repertoire, onChange, onTrain, onModel, onPeek, onLine, draft, line, counting, assisted, onAssisted, best, bestLines, onPlayLine }: Props) {
  const [status, setStatus] = useState('')
  const { history, notes = {}, marks = {}, chapters = [] } = repertoire
  const key = history.join(' ')
  const node = continuations(repertoire.variations, history)
  const custom = Object.fromEntries(Object.keys(node).flatMap((san) => {
    const own = chapters.find((c) => c.path.join(' ') === [...history, san].join(' '))
    return own ? [[san, own.name]] : []
  }))
  const others = useMemo(() => transpositions(repertoire.variations, key ? key.split(' ') : []), [repertoire.variations, key])

  return (
    <>
      <div data-pane="moves" className="moves-top">
        <Branches repertoire={repertoire} line={line} on={at(history)} draft={draft} onPeek={onPeek} onChange={onChange}
          onOpen={(path) => onLine(path)} onTrain={(path) => onTrain([], path)}
          onNew={onLine} />
      </div>
      {history.length > 0 && <div data-pane="moves" className="annotate-box">
        <Annotate key={key} san={moveText(history).split(' ').at(-1)!} mark={marks[key]} note={notes[key] ?? ''}
          onMark={(mark) => { const next = { ...marks }; if (mark) next[key] = mark; else delete next[key]; onChange({ ...repertoire, marks: next }) }}
          onNote={(text) => onChange({ ...repertoire, notes: { ...notes, [key]: text } })} />
      </div>}
      {others.map((path) => (
        <button type="button" data-pane="moves" key={path.join(' ')} onClick={() => onChange({ ...repertoire, history: path })}>Same position by another move order: {path.join(' ')}</button>
      ))}
      <Explorer counting={counting} assisted={assisted} onAssisted={onAssisted} best={best} bestLines={bestLines} onPlayLine={onPlayLine} onPeek={onPeek} active={active} onOpen={(path) => onChange({ ...repertoire, history: path })} onGrow={(variations) => onChange({ ...repertoire, variations })} history={history} variations={repertoire.variations} side={side} covered={Object.keys(node)} names={custom}
        onPlay={(san) => onChange({ ...repertoire, history: [...history, san], variations: addMove(repertoire.variations, history, san) })} />
      <div data-pane="lines">
      <Models fen={at(history)} side={side} onModel={onModel}
        onNote={(text) => onChange({ ...repertoire, notes: { ...notes, [key]: [notes[key], text].filter(Boolean).join('\n') } })} />
      <Lines on={at(history)} onPeek={onPeek} variations={repertoire.variations} onOpen={(path) => onChange({ ...repertoire, history: path })} />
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
        <button type="button" onClick={() => saveFile('chesserie.pgn', exportPgn(repertoire))}>Export PGN</button>
        </div>
        <p role="status">{status}</p>
      </div>
      <div className="tool" data-pane="tools">
        <h3>Check this repertoire</h3>
        <p>Finds lines without your answer and strong opponent moves you have not covered.</p>
      <Gaps on={at(history)} onPeek={onPeek} variations={repertoire.variations} side={side} onOpen={(path) => onChange({ ...repertoire, history: path })} />
      </div>
    </>
  )
}
