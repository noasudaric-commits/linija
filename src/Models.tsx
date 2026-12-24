import { useState } from 'react'
import { findModels, loadModel, type Model, type ModelGame } from './models.ts'

export default function Models({ fen, side, onModel }: { fen: string; side: 'w' | 'b'; onModel: (model: Model) => void }) {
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
      <p>Majstorske partije iz pozicije na ploči. Odaberi jednu i pogađaj poteze svoje strane.</p>
      <button type="button" disabled={busy} onClick={() => run(async () => { const games = await findModels(fen, side); setFound({ fen, games }); return games.length ? '' : 'Za ovu poziciju nema majstorskih partija.' })}>Pronađi partije</button>
      <p role="status">{status}</p>
      {found.fen === fen && found.games.map((g) => (
        <button type="button" className="suggestion" key={g.id} disabled={busy} onClick={() => run(async () => { onModel(await loadModel(g, fen, side)); return '' })}>
          {g.title} <small>{g.won === null ? 'remi' : g.won ? 'pobjeda tvoje strane' : 'poraz tvoje strane'}</small>
        </button>
      ))}
    </div>
  )
}
