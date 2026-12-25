import { useState } from 'react'
import { markNames, marks, type Mark } from './marks.ts'

type Props = { san: string; mark?: Mark; note: string; onMark: (mark?: Mark) => void; onNote: (text: string) => void }

/** Oznaka i komentar uz potez na ploči. */
export default function Annotate({ san, mark, note, onMark, onNote }: Props) {
  const [writing, setWriting] = useState(note !== '')
  return (
    <div className="annotate" role="group" aria-label={`Annotate ${san}`}>
      <div className="mark-row"><b>{san}</b>{marks.map((m) => <button type="button" key={m} data-mark={m} aria-pressed={mark === m} aria-label={markNames[m]} title={markNames[m]} onClick={() => onMark(mark === m ? undefined : m)}>{m}</button>)}
        <button type="button" className="comment" aria-expanded={writing} onClick={() => setWriting(!writing)}>Comment</button></div>
      {writing && <textarea autoFocus={!note} aria-label={`Comment on ${san}`} placeholder={`Comment on ${san}: idea, plan or trap`} rows={2} value={note} onChange={(e) => onNote(e.target.value)} />}
    </div>
  )
}
