import { useEffect, useMemo, useRef, useState } from 'react'
import { branchesOf, removeBranch, renameBranch, type Branch } from './branches.ts'
import { ask } from './dialog'
import { moveText } from './lines.ts'
import { peekable, start, type Peek } from './peek.ts'
import { plural } from './plural.ts'
import type { Repertoire } from './repertoireStorage'

type Props = {
  repertoire: Repertoire; line: string[]; on: string; draft: boolean
  onChange: (next: Repertoire) => void; onOpen: (path: string[]) => void; onTrain: (path: string[]) => void
  onNew: (from: string[], name: string) => void; onPeek: (peek: Peek | null) => void
}

/** Kad sve linije pripadaju istom otvaranju, dovoljna je varijacija. */
const labelOf = (branch: Branch) => (branch.own ? branch.name : branch.name.split(': ').slice(1).join(': ') || branch.name)

/** Linije otvorenog repertoara kao kartice: prebacivanje, nova linija, naziv, trening i brisanje. */
export default function Branches({ repertoire, line, on, draft, onChange, onOpen, onTrain, onNew, onPeek }: Props) {
  const [form, setForm] = useState<'new' | 'rename' | null>(null)
  const [name, setName] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const list = useMemo(() => branchesOf(repertoire), [repertoire])
  const { history } = repertoire
  const at = draft ? -1 : list.findIndex((b) => line.every((san, i) => b.path[i] === san))
  const current = list[at]
  useEffect(() => {
    const [row, tab] = [box.current, box.current?.querySelector<HTMLElement>('[aria-current]')]
    if (row && tab) row.scrollTo(tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.clientWidth) / 2, tab.offsetTop - row.offsetTop - (row.clientHeight - tab.clientHeight) / 2)
  }, [at, list.length])

  function begin(path: string[]) {
    setForm(null)
    onNew(path, name.trim())
  }
  async function remove(branch: Branch) {
    const count = branch.path.length - branch.split
    if (await ask(`Delete the line “${branch.name}”? This removes ${plural(count, 'move', 'moves')} that no other line uses.`, ['Delete', 'Cancel']) === 'Delete') onChange(removeBranch(repertoire, branch))
  }

  return (
    <div className="branches">
      <div className="branches-head">
        <div className="line-tabs" ref={box} role="group" aria-label="Lines in this repertoire">
          {list.map((branch, i) => (
            <button type="button" key={branch.path.join(' ')} aria-current={i === at || undefined} aria-label={`Line ${i + 1}: ${branch.name}`} title={`${branch.name}: ${moveText(branch.path)}`} onClick={() => { setForm(null); onOpen(branch.path) }} {...peekable(() => onPeek({ on, from: start, line: branch.path }), () => onPeek(null))}><small>{i + 1}</small>{labelOf(branch)}</button>
          ))}
          {draft && <button type="button" aria-current="true"><small>{list.length + 1}</small>New line: play its moves</button>}
          {!list.length && !draft && <small className="empty">Play moves on the board to start line 1</small>}
        </div>
        <button type="button" className="add-line" onClick={() => { setName(''); setForm(form === 'new' ? null : 'new') }}>+ New line</button>
        {current && <details className="menu">
          <summary aria-label={`Options for line ${at + 1}`}>⋯</summary>
          <div onClick={(e) => e.currentTarget.closest('details')?.removeAttribute('open')}>
            <button type="button" onClick={() => onTrain(current.path)}>Train this line</button>
            <button type="button" onClick={() => { setName(current.own ? current.name : ''); setForm('rename') }}>Rename line</button>
            <button type="button" onClick={() => void remove(current)}>Delete line</button>
          </div>
        </details>}
      </div>
      {form === 'new' && <form className="new-line" onSubmit={(e) => { e.preventDefault(); begin([]) }}>
        <input autoFocus aria-label="Name of the new line" placeholder="Name (optional, taken from the opening)" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="move-toolbar">
          <button type="submit" className="primary">From the first move</button>
          {history.length > 0 && <button type="button" onClick={() => begin(history)}>From the position on the board</button>}
        </div>
      </form>}
      {form === 'rename' && current && <form className="new-line" onSubmit={(e) => { e.preventDefault(); onChange(renameBranch(repertoire, current, name)); setForm(null) }}>
        <input autoFocus aria-label="Line name" placeholder="Empty: use the opening name" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <div className="move-toolbar"><button type="submit" className="primary">Save name</button><button type="button" onClick={() => setForm(null)}>Cancel</button></div>
      </form>}
    </div>
  )
}
