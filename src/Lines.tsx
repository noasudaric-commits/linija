import { useMemo, useState } from 'react'
import { openingLines } from './lines'
import { croatian } from './croatian'
import type { Variations } from './variations'

export default function Lines({ variations, onOpen }: { variations: Variations; onOpen: (path: string[]) => void }) {
  const [search, setSearch] = useState('')
  const groups = useMemo(() => openingLines(variations), [variations])
  const wanted = search.trim().toLowerCase()
  const shown = groups
    .map((g) => ({ ...g, lines: `${g.name} ${croatian(g.name)}`.toLowerCase().includes(wanted) ? g.lines : g.lines.filter((l) => l.text.toLowerCase().includes(wanted)) }))
    .filter((g) => g.lines.length)
  if (!groups.length) return null

  return (
    <details open>
      <summary>Sve linije ({groups.reduce((n, g) => n + g.lines.length, 0)})</summary>
      <input type="search" aria-label="Traži liniju" placeholder="Traži otvaranje ili potez" value={search} onChange={(e) => setSearch(e.target.value)} />
      {shown.map((group) => (
        <div className="opening" key={group.name}>
          <b>{croatian(group.name)}</b>
          {group.lines.map((line) => <button type="button" key={line.text} onClick={() => onOpen(line.path)}>{line.text}</button>)}
        </div>
      ))}
    </details>
  )
}
