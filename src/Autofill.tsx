import { useEffect, useRef, useState } from 'react'
import { autofill, type Step } from './autofill.ts'
import { chooseMove } from './choose'
import { plural } from './plural.ts'
import type { Stats } from './explorer.ts'
import { moveText } from './lines.ts'
import { addLines } from './train.ts'
import type { Variations } from './variations'

type Props = {
  variations: Variations; side: 'w' | 'b'; goal: number; fenAt: (path: string[]) => string
  known: (path: string[]) => Stats | undefined; load: (path: string[]) => Promise<void>; onGrow: (variations: Variations) => void
}

const most = 80

export default function Autofill({ variations, side, goal, fenAt, known, load, onGrow }: Props) {
  const [found, setFound] = useState<{ steps: Step[]; complete: boolean } | null>(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const stop = useRef(false)
  useEffect(() => () => { stop.current = true }, [])

  async function run() {
    setBusy(true)
    setFound(null)
    stop.current = false
    setStatus('Looking for the most common replies…')
    const steps: Step[] = []
    let read = 0
    const fetchOne = async (path: string[]) => { setStatus(`Reading statistics: position ${++read}. Moves suggested: ${steps.length}.`); await load(path) }
    try {
      const result = await autofill({
        variations, side, goal, max: most, known, load: fetchOne, stopped: () => stop.current,
        choose: async (path) => { if (!known(path)) await fetchOne(path); return chooseMove(fenAt(path), side, known(path)) },
        progress: (found) => { steps.splice(0, steps.length, ...found) },
      })
      steps.splice(0, steps.length, ...result.steps)
      setFound({ steps, complete: result.complete })
      setStatus(steps.length ? '' : result.complete ? 'The goal is already reached.' : stop.current ? 'Stopped.' : 'No suggestions. As White, choose your first move first.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The suggestion could not be built.')
    }
    setBusy(false)
  }

  return (
    <div className="tool">
      <h3>Fill up to the goal</h3>
      <p>Chesserie suggests your answers to the most common replies you have not covered, up to {most} at a time. Nothing is saved until you confirm, and existing moves stay.</p>
      {busy ? <button type="button" onClick={() => { stop.current = true }}>Stop and show what was found</button> : <button type="button" onClick={run}>Build a suggestion</button>}
      <p role="status">{status}</p>
      {found && found.steps.length > 0 && <>
        <p className="lead">{plural(found.steps.length, 'new move', 'new moves')}. {found.complete ? 'They complete the goal.' : 'Some replies will still be uncovered.'}</p>
        <div className="move-toolbar">
          <button type="button" className="primary" onClick={() => { onGrow(addLines(variations, found.steps.map((s) => [...s.path, s.reply, s.answer].join(' ')))); setFound(null); setStatus('Added. Undo it all at once with ⌘Z or the arrow below the board.') }}>Add all ({found.steps.length})</button>
          <button type="button" onClick={() => { setFound(null); setStatus('') }}>Discard</button>
        </div>
        <div className="preview">{found.steps.map((s) => <p key={[...s.path, s.reply].join(' ')}>{moveText([...s.path, s.reply])} <b>{s.answer}</b></p>)}</div>
      </>}
    </div>
  )
}
