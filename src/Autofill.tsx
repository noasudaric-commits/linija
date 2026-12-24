import { useEffect, useRef, useState } from 'react'
import { autofill, type Step } from './autofill.ts'
import { chooseMove } from './choose'
import { plural } from './croatian'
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
    setStatus('Tražim najčešće rupe…')
    const steps: Step[] = []
    let read = 0
    const fetchOne = async (path: string[]) => { setStatus(`Čitam statistiku: ${++read}. pozicija. Predloženo poteza: ${steps.length}.`); await load(path) }
    try {
      const result = await autofill({
        variations, side, goal, max: most, known, load: fetchOne, stopped: () => stop.current,
        choose: async (path) => { if (!known(path)) await fetchOne(path); return chooseMove(fenAt(path), side, known(path)) },
        progress: (found) => { steps.splice(0, steps.length, ...found) },
      })
      steps.splice(0, steps.length, ...result.steps)
      setFound({ steps, complete: result.complete })
      setStatus(steps.length ? '' : result.complete ? 'Cilj je već ispunjen.' : stop.current ? 'Zaustavljeno.' : 'Nema prijedloga. Za bijelog prvo odaberi prvi potez.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Prijedlog nije složen.')
    }
    setBusy(false)
  }

  return (
    <div className="tool">
      <h3>Popuni do cilja</h3>
      <p>Linija predloži tvoje odgovore na najčešće rupe, najviše {most} odjednom. Ništa se ne sprema dok ne potvrdiš, a postojeći potezi ostaju.</p>
      {busy ? <button type="button" onClick={() => { stop.current = true }}>Zaustavi i pokaži dosad nađeno</button> : <button type="button" onClick={run}>Složi prijedlog</button>}
      <p role="status">{status}</p>
      {found && found.steps.length > 0 && <>
        <p className="lead">{plural(found.steps.length, 'novi potez', 'nova poteza', 'novih poteza')}. {found.complete ? 'S njima je cilj ispunjen.' : 'Nakon toga ostaje još rupa.'}</p>
        <div className="move-toolbar">
          <button type="button" className="primary" onClick={() => { onGrow(addLines(variations, found.steps.map((s) => [...s.path, s.reply, s.answer].join(' ')))); setFound(null); setStatus('Dodano. Strelicom ispod ploče ili ⌘Z sve poništavaš odjednom.') }}>Dodaj sve ({found.steps.length})</button>
          <button type="button" onClick={() => { setFound(null); setStatus('') }}>Odbaci</button>
        </div>
        <div className="preview">{found.steps.map((s) => <p key={[...s.path, s.reply].join(' ')}>{moveText([...s.path, s.reply])} <b>{s.answer}</b></p>)}</div>
      </>}
    </div>
  )
}
