import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { summarize } from './summary'
import { percent } from './explorer'
import { playerKey } from './account'
import { plural } from './plural.ts'
import { analyse } from './engine'
import { deviationsKey, findMistakes, isReviewing, loadPuzzles, opened, saveReview, stopReview, unseen } from './review'
import { isMe, readMe } from './me.ts'
import Insights from './Insights.tsx'
import { readStats } from './insights.ts'
import type { Puzzle } from './backup'
import { applyGames, costly, downloadGames, habits, reviewGames, type GameReport, type Site } from './games.ts'
import { moveText } from './lines.ts'
import Accounts from './Accounts.tsx'
import { type Cards } from './schedule'
import type { Parked } from './library.ts'
import type { RepertoireSide } from './repertoireStorage'

const losses = new Map<string, number>()

/** Koliko potez gubi prema najboljem, u centipješacima. */
async function lossOf(path: string[], san: string) {
  const key = [...path, san].join(' ')
  const known = losses.get(key)
  if (known !== undefined) return known
  const game = new Chess()
  for (const m of path) game.move(m)
  const best = (await analyse(game.fen(), 13)).cp
  game.move(san)
  const after = game.isCheckmate() ? -10000 : game.isGameOver() ? 0 : (await analyse(game.fen(), 13)).cp
  const loss = Math.min(1000, Math.max(0, best + after))
  losses.set(key, loss)
  return loss
}

const reviewedKey = 'linija:reviewed'
function readReviewed(): string[] {
  try { const saved = JSON.parse(localStorage.getItem(reviewedKey) ?? '[]'); return Array.isArray(saved) ? saved : [] } catch { return [] }
}

type Player = { user: string; site: Site }
function loadPlayer(): Player | null {
  try {
    const saved = JSON.parse(localStorage.getItem(playerKey) ?? 'null')
    return typeof saved?.user === 'string' && (saved.site === 'Lichess' || saved.site === 'Chess.com') ? saved : null
  } catch { return null }
}


type Props = {
  repertoires: Record<RepertoireSide, Parked[]>
  onOpen: (side: RepertoireSide, path: string[], book: number) => void
  onPuzzle: (puzzle: Puzzle) => void
  preview: GameReport | null
  onPreview: (report: GameReport | null) => void
  cards: Cards
  onCards: (cards: Cards) => void
  onPractice: (source: string) => void
  /** Uključeno je praćenje vlastitih partija. */
  onTrack: () => void
  onAccounts: () => void
  onReview: (report: GameReport) => void
}

export default function Games({ repertoires, onOpen, onPuzzle, preview, onPreview, cards, onCards, onPractice, onTrack, onAccounts, onReview }: Props) {
  const [user, setUser] = useState(() => opened.user || (loadPlayer()?.user ?? ''))
  const [pgn, setPgn] = useState(opened.pgn)
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState<'games' | 'report'>('games')
  const [stats, setStats] = useState(() => readStats(localStorage))
  // Već analizirane partije ne analiziraju se ponovno ni nakon osvježavanja.
  const [mistakes, setMistakes] = useState(() => {
    const saved = loadPuzzles()
    return { ...Object.fromEntries(stats.map((g) => [g.id, saved.filter((p) => p.game === g.id)])), ...opened.mistakes }
  })
  const [filter, setFilter] = useState<'all' | 'you' | 'gap' | 'mistakes'>('all')
  const stop = useRef(false)
  const [most, setMost] = useState(50)
  const [other, setOther] = useState('')
  const [status, setStatus] = useState('')
  const [me, setMe] = useState(() => readMe(localStorage))
  const [from, setFrom] = useState(() => { const p = loadPlayer(); return p && opened.pgn && p.user.toLowerCase() === opened.user.trim().toLowerCase() ? `${p.site} ${p.user.toLowerCase()}` : '' })
  const reports = useMemo(() => (pgn && user ? reviewGames(pgn, user, repertoires) : []), [pgn, user, repertoires])
  const scores = useMemo(() => (pgn && user ? summarize(pgn, user) : []), [pgn, user])

  function show(text: string, player: string) {
    opened.pgn = text
    opened.user = player
    setPgn(text)
  }

  async function download(site: Site, player: string) {
    setBusy(true)
    setStatus('Loading games…')
    let ok = false
    try {
      setUser(player)
      const text = await downloadGames(site, player)
      show(text, player)
      setStatus(text.trim() ? '' : 'This player has no games yet.')
      try { localStorage.setItem(playerKey, JSON.stringify({ user: player.trim(), site })) } catch { /* ime vrijedi do osvježavanja */ }
      setFrom(`${site} ${player.trim().toLowerCase()}`)
      ok = true
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The games could not be loaded.')
    }
    setBusy(false)
    return ok
  }

  // Zapamćenom igraču partije se dohvaćaju same, jednom po otvaranju stranice.
  useEffect(() => {
    const player = loadPlayer()
    // Vlastite partije dohvaća praćenje u pozadini.
    if (!player || isMe(readMe(localStorage), player.user) || opened.auto || opened.pgn || window.claude) return
    opened.auto = true
    void Promise.resolve().then(() => download(player.site, player.user))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Izlazak iz kartice prekida analizu; dotad nađeno ostaje.
  useEffect(() => () => { stop.current = true }, [])

  async function run(list: GameReport[]) {
    setBusy(true)
    stop.current = false
    // Ručna analiza ima prednost pred onom u pozadini.
    stopReview()
    let count = 0
    try {
      while (isReviewing()) await new Promise((r) => setTimeout(r, 50))
      for (const [i, report] of list.entries()) {
        const result = await findMistakes(report, (text) => setStatus(`Game ${i + 1}/${list.length}, ${text}`), () => stop.current, user.trim().toLowerCase())
        if (!result) break
        count += result.found.length
        saveReview(result)
        setMistakes((old) => ({ ...old, [report.id]: result.found }))
        setStats(readStats(localStorage))
      }
      setStatus(`Mistakes found: ${count}. Practise them in Puzzles, My puzzles.`)
    } catch {
      setStatus('The analysis or saving failed.')
    }
    setBusy(false)
  }

  const [reviewed, setReviewed] = useState(readReviewed)
  const [openedAt] = useState(() => Date.now())
  const counted = useMemo(() => applyGames(cards, reports, repertoires, reviewed, openedAt), [cards, reports, repertoires, reviewed, openedAt])
  function countGames() {
    onCards(counted.cards)
    setReviewed(counted.seen)
    try { localStorage.setItem(reviewedKey, JSON.stringify(counted.seen)) } catch { /* iste pozicije ionako više nisu dospjele */ }
    setStatus(`Counted as training: ${plural(counted.hits, 'position', 'positions')}.`)
  }
  const mine = useMemo(() => habits(reports, 'you'), [reports])
  const theirs = useMemo(() => habits(reports, 'gap'), [reports])
  const [costs, setCosts] = useState<Record<string, number>>({})
  const idOf = (r: GameReport) => [r.color, ...r.path, r.played].join(' ')

  // Cijena je zbroj gubitaka u svim tim partijama; računa se u pozadini, pa se popis presloži.
  useEffect(() => {
    let alive = true
    void (async () => {
      const found: Record<string, number> = {}
      for (const habit of [...mine, ...theirs]) {
        let sum = 0
        for (const report of habit.reports) {
          const move = costly(report)
          if (move) sum += await lossOf(move.path, move.san)
          if (!alive) return
        }
        found[idOf(habit.report)] = sum
      }
      if (alive) setCosts(found)
    })().catch(() => { /* bez enginea ostaje poredak po broju */ })
    return () => { alive = false }
  }, [mine, theirs])
  const waiting = useMemo(() => unseen(reports, stats).slice(0, 20), [reports, stats])
  const shown = reports.filter((r) => filter === 'all' || (filter === 'mistakes' ? mistakes[r.id]?.length : r.kind === filter))
  const habit = ({ report: r, count }: { report: GameReport; count: number }) => {
    const id = idOf(r)
    const chosen = preview !== null && id === idOf(preview)
    return (
      <div className="habit" key={id} data-chosen={chosen || undefined}>
        <button type="button" aria-pressed={chosen} onClick={() => onPreview(chosen ? null : r)}>
          <span className="san"><b>{moveText([...r.path, r.played ?? ''])}</b><small>{r.kind === 'you' ? `You left your repertoire, which says ${r.expected.join(' / ')}` : 'Your opponent surprised you, you have no answer'}</small></span>
          <span>{plural(count, 'time', 'times')}{costs[id] >= 10 && <em>−{(costs[id] / 100).toFixed(1)}</em>}</span>
        </button>
        {chosen && <button type="button" className="quiet" onClick={() => onOpen(r.color, r.path, r.book)}>{r.kind === 'you' ? 'Open in repertoire' : 'Add an answer'}</button>}
      </div>
    )
  }
  const ranked = [...mine, ...theirs].sort((a, b) => (costs[idOf(b.report)] ?? 0) - (costs[idOf(a.report)] ?? 0) || b.count - a.count)
  const main = ranked[0]
  const count = mine.length
  useEffect(() => {
    if (!reports.length || !isMe(readMe(localStorage), user)) return
    try { localStorage.setItem(deviationsKey, String(count)) } catch { /* samo prikaz na početnoj */ }
  }, [reports, count, user])

  return (
    <section className="variation-panel" aria-label="Games">
      <Accounts me={me} busy={busy} shown={from} onMe={(next) => { setMe(next); onAccounts(); if (next.length) onTrack() }} onLoad={download} />
      <p role="status">{status}</p>
      {busy && status.startsWith('Game ') && <button type="button" onClick={() => { stop.current = true }}>Stop analysis</button>}
      {!reports.length && !busy && <p>Connect an account to see your games here. Review any of them move by move, and see where you leave your repertoire.</p>}
      {pgn && user && !reports.length && !busy && <p>No games were found for that username.</p>}
      {reports.length > 0 && <div className="subtabs" role="group" aria-label="View">
        <button type="button" aria-pressed={view === 'games'} onClick={() => setView('games')}>Games ({reports.length})</button>
        <button type="button" aria-pressed={view === 'report'} onClick={() => setView('report')}>Report</button>
      </div>}
      {reports.length > 0 && waiting.length > 0 && !busy && <button type="button" onClick={() => run(waiting)}>Find mistakes in {plural(waiting.length, 'game', 'games')}</button>}
      {view === 'report' && reports.length > 0 && <>
        {main && <p className="lead">{Object.keys(costs).length ? main.report.kind === 'you' ? 'What costs you most is playing' : 'The surprise that costs you most is' : main.report.kind === 'you' ? 'You most often leave your repertoire with' : 'Opponents most often surprise you with'} {main.report.played} {main.report.path.length ? `after ${moveText(main.report.path)}` : 'on the first move'}: {plural(main.count, 'time', 'times')} in {plural(reports.length, 'game', 'games')}.</p>}
        {mine.length + theirs.length > 0 && <div className="habits">{ranked.slice(0, 12).map(habit)}<p className="why">The red number is the total loss in pawns across those games, by Stockfish’s evaluation.</p></div>}
        {counted.hits > 0 && <div className="notice"><p>In these games you played {plural(counted.hits, 'repertoire position', 'repertoire positions')} due for review correctly.</p><button type="button" onClick={countGames}>Count as training</button></div>}
        <Insights stats={stats.filter((g) => g.user === user.trim().toLowerCase())} onPractice={onPractice} />
        {scores.length > 0 && (
          <table className="score">
            <thead><tr><th>Your results</th><th>Games</th><th>Wins</th><th>Score</th></tr></thead>
            <tbody>{scores.map((s) => (
              <tr key={s.name}><td>{s.name}</td><td>{s.n}</td><td>{percent(s.wins, s.n)}%</td><td>{percent(s.wins + s.draws / 2, s.n)}%</td></tr>
            ))}</tbody>
          </table>
        )}
      </>}
      {view === 'games' && reports.length > 0 && <>
        <label className="field">Show
          <select value={filter} onChange={(e) => { setFilter(e.target.value as typeof filter); setMost(50) }}>
            <option value="all">All games</option><option value="you">Games where I left my repertoire</option><option value="gap">Games where the opponent surprised me</option><option value="mistakes">Games with mistakes found</option>
          </select>
        </label>
        {!shown.length && <p>No such games.</p>}
        {shown.slice(0, most).map((r) => (
          <article className="game" key={r.id}>
            <span className="result" data-score={r.score ?? undefined}>{r.score === 1 ? 'Won' : r.score === 0 ? 'Lost' : r.score === 0.5 ? 'Draw' : '–'}</span>
            <span className="san"><b>{r.title.replace(/ (1-0|0-1|1\/2-1\/2|\*)?$/, '')}</b><small>{r.kind === 'you' ? `You played ${r.played}, your repertoire says ${r.expected.join(' / ')}`
              : r.kind === 'gap' ? `No answer to ${r.played} in your repertoire`
              : !r.path.length ? 'No repertoire line for this game' : `In your repertoire until move ${Math.ceil(r.path.length / 2)}`}</small></span>
            <button type="button" className="primary" onClick={() => onReview(r)}>Review</button>
            <div className="move-list">
              {r.path.length > 0 && <button type="button" className="quiet" onClick={() => onOpen(r.color, r.path, r.book)}>Open in repertoire</button>}
              {!mistakes[r.id] && <button type="button" className="quiet" disabled={busy} onClick={() => run([r])}>Find mistakes</button>}
              {mistakes[r.id]?.map((m) => (
                <button type="button" className="mistake" key={m.fen} onClick={() => onPuzzle(m)}>
                  {Math.floor((m.ply ?? 0) / 2) + 1}{(m.ply ?? 0) % 2 ? '…' : '.'} {m.played}{(m.loss ?? 0) >= 300 ? '??' : '?'}
                </button>
              ))}
              {mistakes[r.id]?.length === 0 && <small>No big mistakes.</small>}
            </div>
          </article>
        ))}
        {shown.length > most && <button type="button" onClick={() => setMost(most + 50)}>Show more games</button>}
      </>}
      <details className="source"><summary>Another player or a PGN file</summary><div className="stack">
        <input placeholder="Username" aria-label="Another player’s username" value={other} disabled={busy} onChange={(e) => setOther(e.target.value)} />
        {!window.claude && <div className="move-toolbar">
          {(['Lichess', 'Chess.com'] as const).map((site) => (
            <button type="button" key={site} disabled={busy || !other.trim()} onClick={() => void download(site, other)}>Load from {site}</button>
          ))}
        </div>}
        <label className="file-button">Open a PGN file<input type="file" accept=".pgn,.txt" onChange={async (e) => { const player = other.trim() || user; setUser(player); show((await e.target.files?.[0]?.text()) ?? '', player) }} /></label>
      </div></details>
    </section>
  )
}
