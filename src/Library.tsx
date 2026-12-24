import { useState, type FormEvent } from 'react'
import { ask } from './dialog'
import { addRepertoire, nameOf, removeRepertoire, renameRepertoire, repertoiresOf, selectRepertoire } from './library'
import type { RepertoireWorkspace } from './repertoireStorage'
import { countMoves } from './variations'

export default function Library({ workspace, onChange }: { workspace: RepertoireWorkspace; onChange: (next: RepertoireWorkspace) => void }) {
  const [mode, setMode] = useState<'new' | 'rename' | null>(null)
  const [name, setName] = useState('')
  const side = workspace.activeSide
  const list = repertoiresOf(workspace, side)

  function submit(event: FormEvent) {
    event.preventDefault()
    const text = name.trim()
    if (!text) return
    onChange(mode === 'new' ? addRepertoire(workspace, side, text) : renameRepertoire(workspace, side, text))
    setMode(null)
  }

  async function remove() {
    const count = countMoves(workspace.repertoires[side].variations)
    if (await ask(`Obrisati repertoar „${nameOf(workspace, side)}” (poteza: ${count})? Ovo se ne može vratiti bez sigurnosne kopije.`, ['Obriši', 'Odustani']) === 'Obriši') onChange(removeRepertoire(workspace, side))
  }

  return (
    <div className="library">
      <select aria-label="Repertoar" value={0} onChange={(e) => onChange(selectRepertoire(workspace, side, Number(e.target.value)))}>
        {list.map((r, i) => <option key={i} value={i}>{r.name} ({countMoves(r.repertoire.variations)})</option>)}
      </select>
      <details className="menu">
      <summary aria-label="Uredi repertoare">⋯</summary>
      <div onClick={(e) => e.currentTarget.closest('details')?.removeAttribute('open')}>
      <button type="button" onClick={() => { setMode('new'); setName('') }}>Novi repertoar</button>
      <button type="button" onClick={() => { setMode('rename'); setName(nameOf(workspace, side)) }}>Preimenuj</button>
      {list.length > 1 && <button type="button" onClick={remove}>Obriši</button>}
      </div>
      </details>
      {mode && (
        <form onSubmit={submit}>
          <input autoFocus aria-label="Naziv repertoara" placeholder="Npr. Protiv Sicilijanke" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="primary" disabled={!name.trim()}>{mode === 'new' ? 'Napravi' : 'Spremi'}</button>
          <button type="button" onClick={() => setMode(null)}>Odustani</button>
        </form>
      )}
    </div>
  )
}
