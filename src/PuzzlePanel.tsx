import { useEffect, useMemo, useRef, useState } from 'react'
import { isPuzzle, readExtras, type Puzzle } from './backup'
import { readStats } from './insights.ts'
import { isMe, readMe } from './me.ts'
import { nextPersonal, personalSources, readRetries, seenKey } from './personal'
import { buildLesson, lessonKey, readLesson, type Lesson } from './lesson'
import { openingLines, moveText } from './lines.ts'
import type { Parked } from './library.ts'
import { repertoireSlip } from './slips.ts'
import { epd } from './explorer.ts'
import { openings as names } from './openings'
import { Chess } from 'chess.js'
import Icon from './Icon'
import { bestKey, isSource, lives, modes, readBest, runOver, survivalRating, type Mode, type Run } from './modes.ts'
import { angleName, downloadDaily, downloadPuzzles, openingAngle, themes, type Score } from './puzzles'

// Preuzeti puzzle čekaju u redu, da Lichess ne dobiva zahtjev za svaki.
const queue: Record<string, Puzzle[]> = {}

type Props = {
  mode: Mode; onMode: (mode: Mode) => void; wanted: string; onCalc: (fen: string) => void
  puzzle: Puzzle | null; start: string; score: Score; failed: boolean; books: Parked[]
  still: number; onStill: (plies: number) => void
  onPuzzle: (puzzle: Puzzle) => void; onSolution: () => void; onRetry: () => void; onGames: () => void
}

/** Kad su vlastita imena poznata, tuđe partije koje si pregledavao ne ulaze u osobni niz. */
function readMine() {
  const me = readMe(localStorage)
  const all = readStats(localStorage)
  const stats = me.length ? all.filter((g) => isMe(me, g.user)) : all
  const foreign = new Set(all.filter((g) => !stats.includes(g)).map((g) => g.id))
  return { stats, own: (readExtras(localStorage).puzzles ?? []).filter((p) => !p.game || !foreign.has(p.game)) }
}

function readSeen(): string[] {
  try { const saved = JSON.parse(localStorage.getItem(seenKey) ?? '[]'); return Array.isArray(saved) ? saved : [] } catch { return [] }
}

/** Pozicija do koje repertoar često dolazi, a protivnik je u njoj upravo pogriješio. */
async function fromBook(book: Parked): Promise<Puzzle | undefined> {
  const slip = await repertoireSlip(book.repertoire.variations, book.side)
  if (!slip) return undefined
  const game = new Chess()
  let name = ''
  const trail = slip.path.map((san) => { const m = game.move(san); name = names[epd(m.after)] ?? name; return { fen: m.before, move: m.from + m.to } })
  return {
    fen: slip.fen, best: slip.best, played: '', last: slip.uci.slice(0, 4), trail: [...trail, { fen: slip.before, move: slip.uci.slice(0, 4) }].slice(-4),
    why: `From “${book.name}”${name && `, ${name}`}. After ${moveText(slip.path)} your opponent played ${slip.san}, ${slip.label === 'mistake' ? 'a mistake' : 'an inaccuracy'}. Find the best answer.`,
  }
}

/** Stavka izbornika s podizbornikom: svaka vrsta zadataka na jedan klik. */
export function PuzzleMenu({ open, mode, onMode }: { open: boolean; mode: Mode; onMode: (mode: Mode) => void }) {
  return (
    <details className="flyout">
      <summary data-on={open || undefined}><Icon name="puzzle" />Puzzles<Icon name="more" /></summary>
      <div>
        {modes.map((m) => (
          <button type="button" key={m.id} aria-current={(open && mode === m.id) || undefined} onClick={(e) => { e.currentTarget.closest('details')!.open = false; onMode(m.id) }}>
            <Icon name={m.icon} /><span className="san"><b>{m.label}</b><small>{m.small}</small></span>
          </button>
        ))}
      </div>
    </details>
  )
}

export default function PuzzlePanel({ mode, onMode, wanted, onCalc, puzzle, start, score, failed, books, still, onStill, onPuzzle, onSolution, onRetry, onGames }: Props) {
  const [{ own, stats }, setMine] = useState(readMine)
  const [theme, setTheme] = useState(() => (wanted && !isSource(wanted) ? wanted : 'mix'))
  const [mine, setMineSource] = useState(() => (isSource(wanted) ? wanted : 'own'))
  const [run, setRun] = useState<Run>({ solved: 0, missed: 0 })
  const [record, setRecord] = useState(() => readBest(localStorage))
  const [book, setBook] = useState(0)
  const source = mode === 'classic' ? theme : mode === 'repertoire' ? `book ${book}` : mode === 'games' ? mine : mode
  const [lesson, setLesson] = useState(() => readLesson(localStorage, new Date()))
  const [status, setStatus] = useState('')
  const openings = useMemo(() => [...new Set(books.flatMap((b) => openingLines(b.repertoire.variations).map((o) => o.name)))].filter((n) => n !== 'Other'), [books])
  const local = !window.claude
  const started = useRef(false)
  const turn = useRef(0)
  const ticket = useRef(0)

  function keep(next: Lesson) {
    setLesson(next)
    try { localStorage.setItem(lessonKey, JSON.stringify(next)) } catch { /* lekcija vrijedi do osvježavanja */ }
  }

  function show(found: Puzzle, give: (puzzle: Puzzle) => void) {
    try { localStorage.setItem(seenKey, JSON.stringify([found.fen, ...readSeen().filter((f) => f !== found.fen)].slice(0, 300))) } catch { /* redoslijed vrijedi do osvježavanja */ }
    give(found)
  }

  async function next(from: string) {
    const run_ = ++ticket.current
    // Spori odgovor prijašnjeg izbora ne smije zamijeniti novi zadatak.
    const give = (found: Puzzle) => { if (run_ === ticket.current) onPuzzle(found) }
    setStatus('')
    if (from === 'daily') {
      try {
        setStatus('Loading today’s puzzle…')
        const found = await downloadDaily()
        setStatus('')
        give(found)
      } catch (error) { setStatus(error instanceof Error ? error.message : 'The puzzle could not be loaded.') }
      return
    }
    if (from === 'lesson') {
      try {
        let today = readLesson(localStorage, new Date()) ?? lesson
        if (!today || today.day !== new Date().toDateString()) {
          setStatus('Preparing today’s lesson…')
          today = await buildLesson(own, openings.map(openingAngle), local ? (angle) => downloadPuzzles(angle, score.rating) : async () => [], new Date())
          keep(today)
          setStatus('')
        }
        const found = today.puzzles[today.done]
        if (found) give(found)
      } catch (error) { setStatus(error instanceof Error ? error.message : 'The lesson could not be prepared.') }
      return
    }
    if (from === 'me') {
      try {
        setStatus('Choosing a puzzle for you…')
        const seen: string[] = readSeen()
        // Analiza u pozadini možda je u međuvremenu dodala nove pogreške.
        const { own, stats } = readMine()
        setMine({ own, stats })
        const found = await nextPersonal(personalSources(own, stats, openings), readRetries(localStorage, isPuzzle), seen, turn.current++, async (angle) => {
          if (!local) return undefined
          if (!queue[angle]?.length) queue[angle] = await downloadPuzzles(angle, score.rating)
          return queue[angle].shift()
        }, Date.now())
        setStatus(found ? '' : 'Add openings to a repertoire or analyse your games first.')
        if (!found) return
        show(found, give)
      } catch (error) { setStatus(error instanceof Error ? error.message : 'The puzzle could not be loaded.') }
      return
    }
    if (from === 'own') {
      // Prvo dospjeli promašaji iz partija, zatim neviđene pogreške.
      const { own, stats } = readMine()
      setMine({ own, stats })
      const retries = Object.fromEntries(Object.entries(readRetries(localStorage, isPuzzle)).filter(([, r]) => r.puzzle.game))
      const found = await nextPersonal({ own, openings: [], themes: [] }, retries, readSeen(), 0, async () => undefined, Date.now())
        // Kad sve pogreške čekaju svoj dan, vrti ih redom.
        ?? own[(own.findIndex((p) => p.fen === start) + 1) % (own.length || 1)]
      if (found) show(found, give)
      return
    }
    if (from.startsWith('book ')) {
      const chosen = books[Number(from.slice(5))]
      if (!chosen) return
      try {
        // Naizmjence pozicija iz samog repertoara i Lichessov zadatak iz istog otvaranja.
        const angles = openingLines(chosen.repertoire.variations).map((o) => o.name).filter((n) => n !== 'Other')
        const angle = angles.length && local && turn.current % 2 ? angles[Math.floor(Math.random() * Math.min(3, angles.length))] : ''
        turn.current++
        setStatus(angle ? 'Loading a puzzle…' : 'Finding a position from your repertoire…')
        if (angle) {
          const key = openingAngle(angle)
          if (!queue[key]?.length) queue[key] = await downloadPuzzles(key, score.rating).catch(() => [])
          const found = queue[key].shift()
          if (found) { setStatus(''); return give({ ...found, why: `${angle}: an opening from “${chosen.name}”.` }) }
        }
        const found = await fromBook(chosen)
        setStatus(found ? '' : 'No suitable position was found. Add longer lines and try again.')
        if (found) give(found)
      } catch (error) { setStatus(error instanceof Error ? error.message : 'The puzzle could not be loaded.') }
      return
    }
    try {
      const level = survivalRating(run.solved)
      const key = from === 'survival' ? `survival ${level}` : from
      if (!queue[key]?.length) {
        setStatus('Loading puzzles…')
        queue[key] = await (from === 'survival' ? downloadPuzzles('mix', level) : downloadPuzzles(from === 'calc' ? 'mix' : from, score.rating))
      }
      const found = queue[key].shift()
      setStatus('')
      if (!found || run_ !== ticket.current) return
      onPuzzle(found)
      if (from === 'calc') onCalc(found.fen)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'The puzzles could not be loaded.')
    }
  }

  useEffect(() => {
    if (started.current || puzzle) return
    started.current = true
    if (source !== 'own' || own.length) void Promise.resolve().then(() => next(source))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const over = puzzle && !puzzle.best && !puzzle.line?.length
  // Zadatak je odrađen kad je riješen, i iz drugog pokušaja.
  const finished = source === 'lesson' && Boolean(over) && lesson?.puzzles[lesson.done]?.fen === start
  useEffect(() => {
    if (finished && lesson) void Promise.resolve().then(() => keep({ ...lesson, done: lesson.done + 1 }))
  }, [finished, lesson])
  const complete = source === 'lesson' && lesson !== null && lesson.done >= lesson.puzzles.length
  // Poruke o učitavanju završavaju s „…”, a poruke o greškama točkom.
  const stuck = !puzzle && status !== '' && !status.endsWith('…')
  const empty = mode === 'games' && mine === 'own' && !own.length

  // Survival: svaki zadatak broji se jednom (novi zadatak briše ishod), a nakon točnog rješenja sam dolazi sljedeći.
  const survival = mode === 'survival'
  const ended = runOver(run)
  const outcome = survival && puzzle ? failed ? 'missed' : over ? 'solved' : '' : ''
  useEffect(() => {
    if (!outcome) return
    void Promise.resolve().then(() => {
      setRun((now) => ({ ...now, [outcome]: now[outcome] + 1 }))
      if (outcome === 'solved' && run.solved + 1 > record) {
        setRecord(run.solved + 1)
        try { localStorage.setItem(bestKey, String(run.solved + 1)) } catch { /* rekord vrijedi do osvježavanja */ }
      }
    })
  }, [outcome, start]) // eslint-disable-line react-hooks/exhaustive-deps
  const flowing = survival && Boolean(over) && !failed && !ended
  useEffect(() => {
    if (!flowing) return
    const timer = setTimeout(() => void next('survival'), 1000)
    return () => clearTimeout(timer)
  }, [flowing, start]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="variation-panel" aria-label="Puzzles">
      {survival && <div className="run">
        <span className="lives" role="img" aria-label={`${lives - run.missed} of ${lives} tries left`}>{Array.from({ length: lives }, (_, i) => <i key={i} data-lost={i >= lives - run.missed || undefined} />)}</span>
        <span><b>{run.solved}</b> solved</span><span>Best {record}</span>
      </div>}
      {survival && ended && <div className="notice"><p className="lead">{run.solved === record && record > 0 ? 'Your best run so far.' : 'The run is over.'}</p><p>You solved {run.solved} before the third miss. The ones you missed come back under From your games, in the mix.</p>
        <button type="button" className="primary" onClick={() => onMode('survival')}>New run</button></div>}
      {mode === 'classic' && <label className="field">Theme
        <select value={theme} onChange={(e) => { setTheme(e.target.value); void next(e.target.value) }}>
          {!themes.some(([id]) => id === theme) && <option value={theme}>{angleName(theme)}</option>}
          {themes.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>}
      {mode === 'repertoire' && books.length > 0 && <label className="field">Repertoire
        <select value={book} onChange={(e) => { setBook(Number(e.target.value)); void next(`book ${e.target.value}`) }}>
          {books.map((b, i) => <option key={i} value={i}>{b.name} ({b.side === 'w' ? 'White' : 'Black'})</option>)}
        </select>
      </label>}
      {mode === 'repertoire' && !books.length && <p>Add moves to a repertoire first. Puzzles from its positions will appear here.</p>}
      {mode === 'games' && <label className="field">Positions
        <select value={mine} onChange={(e) => { setMineSource(e.target.value); void next(e.target.value) }}>
          <option value="own">Mistakes from my games ({own.length})</option>
          <option value="me">Mix: my mistakes, openings and weak themes</option>
        </select>
      </label>}
      {empty && <div className="notice"><p>Positions from your own games come here after Stockfish has looked for mistakes in them.</p><button type="button" className="primary" onClick={onGames}>Go to my games</button></div>}
      <p role="status">{status}</p>
      {puzzle?.why && <p className="why">{puzzle.why}</p>}
      {puzzle && !puzzle.why && !puzzle.rating && <p className="why">From your game{over ? `: you played ${puzzle.played}` : ''}.</p>}
      <div className="move-toolbar">
        {mode === 'daily' ? <>
          {over && <button type="button" className="primary" onClick={() => onMode('classic')}>More puzzles</button>}
          {stuck && <button type="button" onClick={() => next(source)}>Try again</button>}
        </> : !survival ? <button type="button" className={over ? 'primary' : undefined} onClick={() => next(source)} disabled={empty || complete || (mode === 'repertoire' && !books.length)}>Next puzzle</button>
          : !ended && (failed || stuck) && <button type="button" className="primary" onClick={() => next(source)}>{puzzle ? 'Continue' : 'Try again'}</button>}
        <button type="button" disabled={!puzzle?.best} onClick={onSolution}>Show solution</button>
        {puzzle && !survival && (failed || over) && <button type="button" onClick={onRetry}>Retry</button>}
        {puzzle?.best && !survival && mode !== 'daily' && <button type="button" className="quiet" onClick={() => onCalc(puzzle.fen)}>Full calculation</button>}
      </div>
      {source === 'me' && !stats.length && <div className="notice"><p>For now this mix only uses your openings. Analyse your games to add your mistakes and weak themes.</p><button type="button" onClick={onGames}>Analyse games</button></div>}
      {source === 'lesson' && lesson && <div className="coverage"><span><b>{complete ? 'Today’s lesson is done' : 'Daily lesson'}</b><span>{lesson.done} of {lesson.puzzles.length}</span></span><span className="meter"><i style={{ width: `${(100 * lesson.done) / lesson.puzzles.length}%` }} /></span></div>}
      {mode === 'daily' && over && <p>{failed ? 'Done for today.' : 'Solved at the first try.'} A new puzzle comes tomorrow.</p>}
      {!survival && <dl className="facts">
        <div><dt>Your rating</dt><dd>{score.rating}</dd></div>
        <div><dt>Streak</dt><dd>{score.streak}</dd></div>
        <div><dt>Solved</dt><dd>{score.solved}/{score.solved + score.failed}</dd></div>
      </dl>}
      {over && puzzle.rating && <p>Difficulty {puzzle.rating}{themes.some(([id]) => puzzle.themes?.includes(id)) && `. Themes: ${themes.filter(([id]) => puzzle.themes?.includes(id)).map(([, l]) => l).join(', ')}`}</p>}
      {!survival && mode !== 'daily' && <label className="field">Visualisation
        <select value={still} onChange={(e) => onStill(Number(e.target.value))}>
          <option value={0}>Off</option><option value={2}>2 moves ahead</option><option value={4}>4 moves ahead</option>
        </select>
      </label>}
      {still > 0 && puzzle?.best && <p>{puzzle.trail ? 'The board stays still. Imagine the numbered arrows in order, then click the start and target square of your move.' : 'This puzzle has no earlier moves, so the board is shown as usual.'}</p>}
    </section>
  )
}
