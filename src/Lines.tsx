import { useMemo, useState } from 'react'
import { openingLines } from './lines'
import { peekable, start, type Peek } from './peek.ts'
import type { Variations } from './variations'

export default function Lines({ variations, onOpen, on, onPeek }: { variations: Variations; onOpen: (path: string[]) => void; on: string; onPeek: (peek: Peek | null) => void }) {
  const [search, setSearch] = useState('')
  const groups = useMemo(() => openingLines(variations), [variations])
  const wanted = search.trim().toLowerCase()
  const shown = groups
    .map((g) => ({ ...g, lines: g.name.toLowerCase().includes(wanted) ? g.lines : g.lines.filter((l) => l.text.toLowerCase().includes(wanted)) }))
    .filter((g) => g.lines.length)
  if (!groups.length) return null

  return (
    <details open>
      <summary>All lines ({groups.reduce((n, g) => n + g.lines.length, 0)})</summary>
      <input type="search" aria-label="Search lines" placeholder="Search an opening or a move" value={search} onChange={(e) => setSearch(e.target.value)} />
      {shown.map((group) => (
        <div className="opening" key={group.name}>
          <b>{group.name}</b>
          {group.lines.map((line) => <button type="button" key={line.text} {...peekable(() => onPeek({ on, from: start, line: line.path }), () => onPeek(null))} onClick={() => onOpen(line.path)}>{line.text}</button>)}
        </div>
      ))}
    </details>
  )
}
