import { useEffect, useMemo, useRef, useState } from 'react'
import Accounts from './Accounts.tsx'
import { peekable, start, type Peek } from './peek.ts'
import { percent } from './explorer.ts'
import { downloadGames, reviewGames, type GameReport, type Site } from './games.ts'
import { moveText } from './lines.ts'
import { lossOf } from './loss.ts'
import { readMe } from './me.ts'
import { gameLines } from './mygames.ts'
import { plural } from './plural.ts'
import { stopReview } from './review'
import { addLines } from './train.ts'
import { countMoves } from './variations'

type Side = 'w' | 'b'
const none = (side: Side) => [{ name: '', side, repertoire: { history: [], variations: {} } }]
/** Potez koji gubi barem pješaka ne predlaže se kao dio repertoara. */
const bad = 100

type Props = { on: string; onPeek: (peek: Peek | null) => void;  side: Side; onSide: (side: Side) => void; onAdd: (lines: string[]) => void; onAccounts: () => void; onCancel: () => void }

/** Repertoar iz vlastitih partija: samo prijedlog, sprema se tek potvrdom i uvijek kao zaseban repertoar. */
export default function FromGames({ side, onSide, onAdd, onAccounts, onCancel, on: board, onPeek }: Props) {
  const [me, setMe] = useState(() => readMe(localStorage))
  const [reports, setReports] = useState<GameReport[]>([])
  const [status, setStatus] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const [losses, setLosses] = useState<Record<string, number>>({})
  const [checked, setChecked] = useState('')
  const [picked, setPicked] = useState<Record<string, boolean>>({})
  const lines = useMemo(() => gameLines(reports.filter((r) => r.color === side), side), [reports, side])
  const ready = checked === side

  async function load(site: Site, user: string) {
    setBusy(true)
    setProblem('')
    setStatus(`Loading your games from ${site}…`)
    let ok = false
    try {
      const found = reviewGames(await downloadGames(site, user), user, { w: none('w'), b: none('b') })
      setReports((old) => [...old.filter((r) => !found.some((f) => f.id === r.id)), ...found])
      setChecked('')
      ok = true
    } catch (error) { setProblem(error instanceof Error ? error.message : 'The games could not be loaded.') }
    setStatus('')
    setBusy(false)
    return ok
  }

  async function loadAll() { for (const m of readMe(localStorage)) if (!await load(m.site, m.user)) return }

  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    // Pozadinska analiza bi dijelila isti engine i isto ograničenje zahtjeva.
    stopReview()
    void Promise.resolve().then(loadAll)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!lines.length || busy) return
    let alive = true
    void (async () => {
      const found: Record<string, number> = {}
      for (const { path } of lines) {
        for (let i = side === 'w' ? 0 : 1; i < path.length; i += 2) {
          const key = path.slice(0, i + 1).join(' ')
          if (key in found) continue
          found[key] = await lossOf(path.slice(0, i), path[i])
          if (!alive) return
          setLosses({ ...found })
        }
      }
      setChecked(side)
    })().catch(() => { if (alive) { setProblem('Stockfish did not start, so these moves are not checked.'); setChecked(side) } })
    return () => { alive = false }
  }, [lines, side, busy])

  const mistake = (path: string[]) => path.findIndex((_, i) => losses[path.slice(0, i + 1).join(' ')] >= bad)
  const on = (path: string[]) => picked[path.join(' ')] ?? mistake(path) < 0
  const chosen = lines.filter((l) => on(l.path)).map((l) => l.path.join(' '))
  const count = countMoves(addLines({}, chosen))
  const total = reports.filter((r) => r.color === side).length

  return (
    <section className="variation-panel" aria-label="Build from my games">
      <p>Chesserie takes the moves you play most often and the replies you keep meeting. You choose what to add, and your other repertoires stay as they are.</p>
      {!me.length && <Accounts me={me} busy={busy} shown="" onMe={(next) => { setMe(next); onAccounts() }} onLoad={load} />}
      {me.length > 0 && <div className="colors" role="group" aria-label="Colour">{(['w', 'b'] as const).map((color) => (
        <button type="button" key={color} aria-pressed={side === color} onClick={() => { setChecked(''); onSide(color) }}><span className={`turn ${color}`} aria-hidden="true" /><span><b>{color === 'w' ? 'White' : 'Black'}</b><small>{plural(reports.filter((r) => r.color === color).length, 'game', 'games')}</small></span></button>
      ))}</div>}
      <p role="status">{problem || status || (lines.length > 0 && !ready ? 'Stockfish is checking your moves…' : '')}</p>
      {problem && !busy && me.length > 0 && !reports.length && <button type="button" onClick={() => void loadAll()}>Try again</button>}
      {me.length > 0 && !busy && !problem && !lines.length && <p>{total ? 'You have not reached the same position twice yet. Play a few more games and come back.' : `No recent games as ${side === 'w' ? 'White' : 'Black'}.`}</p>}
      {lines.length > 0 && <div>
        {lines.map(({ path, n, score, name }) => {
          const at = mistake(path)
          return (
            <label className="pick" {...peekable(() => onPeek({ on: board, from: start, line: path }), () => onPeek(null))} key={path.join(' ')}>
              <input type="checkbox" checked={on(path)} onChange={(e) => setPicked({ ...picked, [path.join(' ')]: e.target.checked })} />
              <span className="san"><b>{name}</b><small>{moveText(path)}</small>{at >= 0 && <small className="bad">{Math.floor(at / 2) + 1}{at % 2 ? '…' : '.'}{path[at]} loses about {(losses[path.slice(0, at + 1).join(' ')] / 100).toFixed(1)} pawns</small>}</span>
              <span className="san"><small>{plural(n, 'game', 'games')}</small><small>{percent(score, 1)}% score</small></span>
            </label>
          )
        })}
      </div>}
      <div className="move-toolbar">
        {lines.length > 0 && <button type="button" className="primary" disabled={!ready || !chosen.length} onClick={() => onAdd(chosen)}>{ready ? `Create repertoire (${plural(count, 'move', 'moves')})` : 'Checking…'}</button>}
        <button type="button" className="quiet" onClick={onCancel}>Cancel</button>
      </div>
    </section>
  )
}
