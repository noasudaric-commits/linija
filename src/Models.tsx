import { useState } from 'react'
import { findModels, findPlans, loadModel, type Model, type ModelGame, type Plan } from './models.ts'

type Props = { fen: string; side: 'w' | 'b'; onModel: (model: Model) => void; onNote: (text: string) => void }

export default function Models({ fen, side, onModel, onNote }: Props) {
  const [idea, setIdea] = useState<{ fen: string; plans: Plan[]; n: number }>({ fen: '', plans: [], n: 0 })
  const summary = `In the next ten moves masters most often play ${idea.plans.map((p) => `${p.move} (${p.n}/${idea.n})`).join(', ')}.`
  const [found, setFound] = useState<{ fen: string; games: ModelGame[] }>({ fen: '', games: [] })
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  async function run(task: () => Promise<string>) {
    setBusy(true)
    setStatus('Loading…')
    try { setStatus(await task()) } catch (error) { setStatus(error instanceof Error ? error.message : 'The games could not be loaded.') }
    setBusy(false)
  }

  return (
    <div className="tool">
      <h3>Model games</h3>
      <p>Master games from the position on the board. Guess your side’s moves, or see what is usually played next.</p>
      <button type="button" disabled={busy} onClick={() => run(async () => { const games = await findModels(fen, side); setFound({ fen, games }); return games.length ? '' : 'There are no master games from this position.' })}>Find games</button>
      <button type="button" disabled={busy} onClick={() => run(async () => { const found = await findPlans(fen, side, setStatus); setIdea({ fen, ...found }); return found.plans.length ? '' : 'There are too few games for a common plan.' })}>Typical plans</button>
      <p role="status">{status}</p>
      {idea.fen === fen && idea.plans.length > 0 && <><p className="lead">{summary}</p><button type="button" onClick={() => { onNote(summary); setStatus('The plan is saved as a note on this position. You will see it in training.') }}>Save with this line</button></>}
      {found.fen === fen && found.games.map((g) => (
        <button type="button" className="suggestion" key={g.id} disabled={busy} onClick={() => run(async () => { onModel(await loadModel(g, fen, side)); return '' })}>
          {g.title} <small>{g.won === null ? 'draw' : g.won ? 'your side won' : 'your side lost'}</small>
        </button>
      ))}
    </div>
  )
}
