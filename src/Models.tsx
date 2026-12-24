import { useState } from 'react'
import { findModels, findPlans, loadModel, type Model, type ModelGame, type Plan } from './models.ts'

type Props = { fen: string; side: 'w' | 'b'; onModel: (model: Model) => void; onNote: (text: string) => void }

export default function Models({ fen, side, onModel, onNote }: Props) {
  const [idea, setIdea] = useState<{ fen: string; plans: Plan[]; n: number }>({ fen: '', plans: [], n: 0 })
  const summary = `Majstori u sljedećih deset poteza najčešće igraju ${idea.plans.map((p) => `${p.move} (${p.n}/${idea.n})`).join(', ')}.`
  const [found, setFound] = useState<{ fen: string; games: ModelGame[] }>({ fen: '', games: [] })
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(task: () => Promise<string>) {
    setBusy(true)
    setStatus('Dohvaćam…')
    try { setStatus(await task()) } catch (error) { setStatus(error instanceof Error ? error.message : 'Partije nisu dohvaćene.') }
    setBusy(false)
  }

  return (
    <div className="tool">
      <h3>Uzorne partije</h3>
      <p>Majstorske partije iz pozicije na ploči. Pogađaj poteze svoje strane ili pogledaj što se najčešće igra dalje.</p>
      <button type="button" disabled={busy} onClick={() => run(async () => { const games = await findModels(fen, side); setFound({ fen, games }); return games.length ? '' : 'Za ovu poziciju nema majstorskih partija.' })}>Pronađi partije</button>
      <button type="button" disabled={busy} onClick={() => run(async () => { const found = await findPlans(fen, side, setStatus); setIdea({ fen, ...found }); return found.plans.length ? '' : 'Partija je premalo za zajednički plan.' })}>Tipični planovi</button>
      <p role="status">{status}</p>
      {idea.fen === fen && idea.plans.length > 0 && <><p className="lead">{summary}</p><button type="button" onClick={() => { onNote(summary); setStatus('Plan je spremljen u komentar pozicije i vidjet ćeš ga u treningu.') }}>Spremi uz liniju</button></>}
      {found.fen === fen && found.games.map((g) => (
        <button type="button" className="suggestion" key={g.id} disabled={busy} onClick={() => run(async () => { onModel(await loadModel(g, fen, side)); return '' })}>
          {g.title} <small>{g.won === null ? 'remi' : g.won ? 'pobjeda tvoje strane' : 'poraz tvoje strane'}</small>
        </button>
      ))}
    </div>
  )
}
