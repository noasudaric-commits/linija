import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { summarize } from './summary'
import { percent } from './explorer'
import { playerKey } from './account'
import { croatian, plural } from './croatian'
import { analyse } from './engine'
import Insights from './Insights.tsx'
import type { Eval } from './classify.ts'
import { gameStat, lossAt, readStats, statsKey, version, type GameStat } from './insights.ts'
import { puzzlesKey, type Puzzle } from './backup'
import { applyGames, costly, downloadGames, habits, reviewGames, type GameReport, type Site } from './games.ts'
import { moveText } from './lines.ts'
import { login, loginProblem, readAccount } from './account'
import { type Cards } from './schedule'
import type { Parked } from './library.ts'
import type { RepertoireSide } from './repertoireStorage'

function load(): Puzzle[] {
  try { return JSON.parse(localStorage.getItem(puzzlesKey) ?? '[]') } catch { return [] }
}

const remember = (id: string, found: Puzzle[]) => (opened.mistakes = { ...opened.mistakes, [id]: found })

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

// Učitane partije ostaju dok je stranica otvorena, i kad prijeđeš u drugu karticu.
const opened = { user: '', pgn: '', auto: false, mistakes: {} as Record<string, Puzzle[]> }

async function findMistakes(report: GameReport, progress: (text: string) => void, stopped: () => boolean, user: string): Promise<{ found: Puzzle[]; stat: GameStat } | null> {
  const game = new Chess()
  const fens = [game.fen()]
  const played: { fen: string; move: string }[] = []
  for (const san of report.moves) { const m = game.move(san); played.push({ fen: m.before, move: m.from + m.to + (m.promotion ?? '') }); fens.push(game.fen()) }
  const evals: Eval[] = []
  for (const [i, fen] of fens.entries()) {
    if (stopped()) return null
    progress(`potez ${Math.ceil(i / 2)}/${Math.ceil(fens.length / 2)}`)
    const position = new Chess(fen)
    evals.push(position.isGameOver()
      ? { cp: position.isCheckmate() ? -10000 : 0, best: '' }
      : await analyse(fen, 11).then(({ cp, best, lines }) => ({ cp, best, pv: lines[0]?.pv })))
  }
  const found = report.moves.flatMap((san, i): Puzzle[] => {
    const mine = (i % 2 === 0) === (report.color === 'w')
    const loss = lossAt(evals, i)
    return mine && loss >= 150 ? [{ fen: fens[i], best: evals[i].best, played: san, trail: played.slice(Math.max(0, i - 4), i), last: played[i - 1]?.move, loss, ply: i, game: report.id }] : []
  })
  return { found, stat: gameStat(report, user, fens, evals) }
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
}

export default function Games({ repertoires, onOpen, onPuzzle, preview, onPreview, cards, onCards, onPractice }: Props) {
  const [user, setUser] = useState(() => opened.user || (loadPlayer()?.user ?? ''))
  const [pgn, setPgn] = useState(opened.pgn)
  const [busy, setBusy] = useState(false)
  const [stats, setStats] = useState(() => readStats(localStorage))
  // Već analizirane partije ne analiziraju se ponovno ni nakon osvježavanja.
  const [mistakes, setMistakes] = useState(() => {
    const saved = load()
    return { ...Object.fromEntries(stats.map((g) => [g.id, saved.filter((p) => p.game === g.id)])), ...opened.mistakes }
  })
  const [filter, setFilter] = useState<'all' | 'you' | 'gap' | 'mistakes'>('all')
  const stop = useRef(false)
  const [status, setStatus] = useState('')
  const reports = useMemo(() => (pgn && user ? reviewGames(pgn, user, repertoires) : []), [pgn, user, repertoires])
  const scores = useMemo(() => (pgn && user ? summarize(pgn, user) : []), [pgn, user])
  const now = new Date()
  const month = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}`
  const name = encodeURIComponent(user.trim().toLowerCase())

  function show(text: string, player: string) {
    opened.pgn = text
    opened.user = player
    setPgn(text)
  }

  async function download(site: Site, player: string) {
    setBusy(true)
    setStatus('Dohvaćam partije…')
    try {
      const text = await downloadGames(site, player)
      show(text, player)
      setStatus(text.trim() ? 'Partije su učitane.' : 'Nema odigranih partija.')
      try { localStorage.setItem(playerKey, JSON.stringify({ user: player.trim(), site })) } catch { /* ime vrijedi do osvježavanja */ }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Partije nisu dohvaćene.')
    }
    setBusy(false)
  }

  // Zapamćenom igraču partije se dohvaćaju same, jednom po otvaranju stranice.
  useEffect(() => {
    const player = loadPlayer()
    if (!player || opened.auto || opened.pgn || window.claude) return
    opened.auto = true
    void Promise.resolve().then(() => download(player.site, player.user))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Izlazak iz kartice prekida analizu; dotad nađeno ostaje.
  useEffect(() => () => { stop.current = true }, [])

  async function run(list: GameReport[]) {
    setBusy(true)
    stop.current = false
    let all = load()
    let count = 0
    try {
      for (const [i, report] of list.entries()) {
        const result = await findMistakes(report, (text) => setStatus(`Partija ${i + 1}/${list.length}, ${text}`), () => stop.current, user.trim().toLowerCase())
        if (!result) break
        const { found, stat } = result
        count += found.length
        remember(report.id, found)
        setMistakes((old) => ({ ...old, [report.id]: found }))
        const kept = [stat, ...readStats(localStorage).filter((g) => g.id !== stat.id)].slice(0, 300)
        setStats(kept)
        localStorage.setItem(statsKey, JSON.stringify(kept))
        const old = all
        all = [...found, ...old.filter((p) => !found.some((f) => f.fen === p.fen))].slice(0, 200)
        localStorage.setItem(puzzlesKey, JSON.stringify(all))
      }
      setStatus(`Pronađenih pogrešaka: ${count}. Možeš ih vježbati u kartici Zadaci.`)
    } catch {
      setStatus('Analiza ili spremanje nije uspjelo.')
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
    setStatus(`U trening je uračunato: ${plural(counted.hits, 'pogođena pozicija', 'pogođene pozicije', 'pogođenih pozicija')}.`)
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
  const analysed = useMemo(() => new Set(stats.filter((g) => g.v === version).map((g) => g.id)), [stats])
  const waiting = reports.filter((r) => !analysed.has(r.id)).slice(0, 20)
  const shown = reports.filter((r) => filter === 'all' || (filter === 'mistakes' ? mistakes[r.id]?.length : r.kind === filter))
  const account = readAccount()
  const habit = ({ report: r, count }: { report: GameReport; count: number }) => {
    const id = idOf(r)
    const chosen = preview !== null && id === idOf(preview)
    return (
      <div className="habit" key={id} data-chosen={chosen || undefined}>
        <button type="button" aria-pressed={chosen} onClick={() => onPreview(chosen ? null : r)}>
          <span className="san"><b>{moveText([...r.path, r.played ?? ''])}</b><small>{r.kind === 'you' ? `Ti si skrenuo, repertoar kaže ${r.expected.join(' / ')}` : 'Protivnik je iznenadio, nemaš odgovor'}</small></span>
          <span>{plural(count, 'put', 'puta', 'puta')}{costs[id] >= 10 && <em>−{(costs[id] / 100).toFixed(1).replace('.', ',')}</em>}</span>
        </button>
        {chosen && <button type="button" className="quiet" onClick={() => onOpen(r.color, r.path, r.book)}>{r.kind === 'you' ? 'Otvori u repertoaru' : 'Dodaj odgovor'}</button>}
      </div>
    )
  }
  const ranked = [...mine, ...theirs].sort((a, b) => (costs[idOf(b.report)] ?? 0) - (costs[idOf(a.report)] ?? 0) || b.count - a.count)
  const main = ranked[0]
  const count = mine.length
  useEffect(() => {
    if (!reports.length) return
    try { localStorage.setItem('linija:deviations', String(count)) } catch { /* samo prikaz na početnoj */ }
  }, [reports, count])

  return (
    <section className="variation-panel" aria-label="Partije">
      {!reports.length && <p>Upiši svoje korisničko ime s Lichessa ili Chess.coma i dohvati partije. Linija će pokazati gdje skrećeš s repertoara i koje te pogreške najviše koštaju.</p>}
      {main && <p className="lead">{Object.keys(costs).length ? main.report.kind === 'you' ? 'Najviše te košta skretanje' : 'Najviše te košta protivnikovo iznenađenje' : main.report.kind === 'you' ? 'Najčešće skrećeš potezom' : 'Protivnici te najčešće iznenade potezom'} {main.report.played} nakon {main.report.path.length ? moveText(main.report.path) : 'početka'}: {plural(main.count, 'put', 'puta', 'puta')} u {plural(reports.length, 'partiji', 'partije', 'partija')}.</p>}
      {mine.length + theirs.length > 0 && <div className="habits">{ranked.slice(0, 12).map(habit)}<p className="why">Crveni broj je ukupni gubitak u pješacima u tim partijama, po ocjeni Stockfisha.</p></div>}
      <Insights stats={stats.filter((g) => g.user === user.trim().toLowerCase())} onPractice={onPractice} />
      {counted.hits > 0 && <div className="notice"><p>U ovim partijama iz repertoara si pogodio {plural(counted.hits, 'poziciju', 'pozicije', 'pozicija')} za ponavljanje.</p><button type="button" onClick={countGames}>Uračunaj u trening</button></div>}
      <details className="source" open={!reports.length || undefined}><summary>Račun i izvor partija</summary><div className="stack">
      {!window.claude && (account
        ? <p>Povezan Lichess račun: <b>{account}</b></p>
        : <button type="button" onClick={() => void login()}>Poveži Lichess račun</button>)}
      {loginProblem() && <p>{loginProblem()}</p>}
      <input placeholder="Tvoje korisničko ime" aria-label="Korisničko ime" value={user} disabled={busy} onChange={(e) => { opened.user = e.target.value; setUser(e.target.value) }} />
      {name && (
        <p>Ručno preuzimanje: <a target="_blank" rel="noreferrer" href={`https://lichess.org/api/games/user/${name}?max=50`}>Lichess</a> ili{' '}
          <a target="_blank" rel="noreferrer" href={`https://api.chess.com/pub/player/${name}/games/${month}/pgn`}>Chess.com (ovaj mjesec)</a></p>
      )}
      {name && !window.claude && (
        <div className="move-toolbar">
          {(['Lichess', 'Chess.com'] as const).map((site) => (
            <button type="button" key={site} disabled={busy} onClick={() => download(site, user)}>Dohvati s {site === 'Lichess' ? 'Lichessa' : 'Chess.coma'}</button>
          ))}
        </div>
      )}
      <label className="file-button">Učitaj PGN datoteku<input type="file" accept=".pgn,.txt" onChange={async (e) => show((await e.target.files?.[0]?.text()) ?? '', user)} /></label>
      </div></details>
      {pgn && user && !reports.length && <p>Nema partija za to korisničko ime.</p>}
      <p role="status">{status}</p>
      {busy && status.startsWith('Partija') && <button type="button" onClick={() => { stop.current = true }}>Zaustavi analizu</button>}
      {reports.length > 0 && waiting.length > 0 && !busy && <button type="button" className="primary" onClick={() => run(waiting)}>Nađi pogreške u {plural(waiting.length, 'partiji', 'partije', 'partija')}</button>}
      {scores.length > 0 && (
        <table className="score">
          <thead><tr><th>Tvoj učinak</th><th>Partija</th><th>Pobjede</th><th>Bodovi</th></tr></thead>
          <tbody>{scores.map((s) => (
            <tr key={s.name}><td>{s.name.replace(/^(.*) \((bijeli|crni)\)$/, (_, name, side) => `${croatian(name)} (${side})`)}</td><td>{s.n}</td><td>{percent(s.wins, s.n)}%</td><td>{percent(s.wins + s.draws / 2, s.n)}%</td></tr>
          ))}</tbody>
        </table>
      )}
      {reports.length > 0 && (
        <div className="subtabs" role="group" aria-label="Prikaži partije">
          {([['all', 'Sve'], ['you', 'Moja odstupanja'], ['gap', 'Protivnikova'], ['mistakes', 'S pogreškama']] as const).map(([id, label]) => (
            <button type="button" key={id} aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
          ))}
        </div>
      )}
      {reports.length > 0 && !shown.length && <p>Nema takvih partija.</p>}
      {shown.map((r) => (
        <article key={r.id}>
          <strong>{r.title}</strong>
          <p>{r.kind === 'you' ? `Skrenuo si: ${r.played}, repertoar kaže ${r.expected.join(' / ')}`
            : r.kind === 'gap' ? `Rupa: nemaš odgovor na ${r.played}`
            : !r.path.length ? 'U repertoaru još nema linije za ovu partiju.'
            : `Priprema završava nakon ${Math.ceil(r.path.length / 2)}. poteza`}{r.path.length > 0 && <small> ({r.bookName})</small>}</p>
          <button type="button" onClick={() => onOpen(r.color, r.path, r.book)}>Otvori poziciju</button>{' '}
          <button type="button" disabled={busy} onClick={() => run([r])}>Nađi pogreške</button>
          {mistakes[r.id] && (mistakes[r.id].length ? (
            <div className="move-list">{mistakes[r.id].map((m) => (
              <button type="button" className="mistake" key={m.fen} onClick={() => onPuzzle(m)}>
                {Math.floor((m.ply ?? 0) / 2) + 1}{(m.ply ?? 0) % 2 ? '…' : '.'} {m.played}{(m.loss ?? 0) >= 300 ? '??' : '?'}
              </button>
            ))}</div>
          ) : <p>Bez većih pogrešaka.</p>)}
        </article>
      ))}
    </section>
  )
}
