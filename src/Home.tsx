import { useState, type ReactNode } from 'react'
import { Chess } from 'chess.js'
import { lastKey, lastLesson, repeated } from './last.ts'
import { readMe } from './me.ts'
import { kindNames, readStats } from './insights.ts'
import { loadPuzzles } from './review'
import type { Puzzle } from './backup'
import { lessonSize, readLesson } from './lesson.ts'
import { moveText, openingStarts } from './lines.ts'
import { backupDue, streakKey } from './backup'
import { progress, quota, type Cards, type Daily } from './schedule'
import { plural } from './plural.ts'
import { readBand } from './local.ts'
import { analyseCoverage, readGoal } from './coverage.ts'
import { readToken } from './account'
import { readFilter, statsKey, type Stats } from './explorer.ts'
import { countMoves } from './variations'
import type { Parked } from './library.ts'
import type { Repertoire } from './repertoireStorage'
import { continuations } from './variations'

type Side = 'w' | 'b'
type Props = {
  repertoires: Record<Side, Repertoire>; cards: Cards; now: number; daily: Daily; limit: number; savedAt: number; onBackup: () => void; onFix: (puzzle: Puzzle) => void; onPractice: (source: string) => void
  onTrain: (side: Side, path: string[]) => void; onReview: () => void; onPlay: () => void
  guide: ReactNode; onCreate: () => void; onBoard: () => void; onGames: () => void; onLesson: () => void; onSelect: (side: Side, book: number, path?: string[]) => void
  books: Record<Side, Parked[]>
}

const waiting = (n: number) => `${plural(n, 'move', 'moves')} to review`
const colour = { w: 'White', b: 'Black' }

function readStreak(): { days: number; lines: number } {
  try { return JSON.parse(localStorage.getItem(streakKey) ?? 'null') ?? { days: 0, lines: 0 } } catch { return { days: 0, lines: 0 } }
}

/** Pokrivenost iz već preuzete statistike; repertoar bez podataka se izostavlja. */
function readCoverage(books: Record<Side, Parked[]>) {
  let cache: Record<string, Stats> = {}
  try { cache = JSON.parse(localStorage.getItem('linija:stats') ?? '{}') ?? {} } catch { /* nema statistike */ }
  // Bez prijave pokrivenost ovisi o odabranom rejtingu i računa se tek u repertoaru.
  if (!readToken() && readBand(localStorage)) return []
  const filter = readToken() ? readFilter(localStorage.getItem('linija:filter')) : null
  const at = (path: string[]) => { const game = new Chess(); for (const san of path) game.move(san); return game.fen() }
  return (['w', 'b'] as const).flatMap((side) => books[side].flatMap(({ repertoire }, book) => {
    let seen = 0
    const { done, unknown } = analyseCoverage(repertoire.variations, side, (path) => { const s = cache[statsKey(filter, at(path))]; if (s) seen++; return s }, readGoal(localStorage))
    return seen ? [{ side, book, done, unknown }] : []
  }))
}

export default function Home({ repertoires, cards, now, daily, limit, savedAt, onBackup, onFix, onPractice, books, onTrain, onReview, onPlay, guide, onCreate, onBoard, onGames, onLesson, onSelect }: Props) {
  const sides = (['w', 'b'] as const).map((side) => ({ side, ...progress(repertoires[side].variations, [], side, cards, now) }))
  const sum = (key: 'total' | 'learned' | 'due') => sides[0][key] + sides[1][key]
  const today = quota(sum('due'), daily, limit)
  const next = [...sides].sort((a, b) => b.due - a.due)[0]
  const streak = readStreak()
  const [coverage] = useState(() => readCoverage(books))
  const [lesson] = useState(() => readLesson(localStorage, new Date()))
  const [deviations] = useState(() => localStorage.getItem('linija:deviations'))
  const rows = sides.flatMap(({ side }) => {
    const starts = openingStarts(repertoires[side].variations)
    return starts.map(({ name, prefix }) => {
      const stats = progress(continuations(repertoires[side].variations, prefix), prefix, side, cards, now)
      // Isto ime dvaput: razlikuju se po potezima.
      const via = starts.filter((o) => o.name === name).length > 1 ? moveText(prefix) : ''
      return { side, prefix, name, via, ...stats }
    })
  })
  const byDue = [...rows].sort((a, b) => b.due - a.due || a.name.localeCompare(b.name))
  const [all, setAll] = useState(false)
  const [last] = useState(() => lastLesson(readStats(localStorage), readMe(localStorage), loadPuzzles(), localStorage.getItem(lastKey)))
  const [again] = useState(() => last && repeated(readStats(localStorage), readMe(localStorage), last.game))
  const result = last && (last.game.score === null ? '' : last.game.score === 1 ? ', won' : last.game.score ? ', drawn' : ', lost')
  const empty = [...books.w, ...books.b].every((b) => !countMoves(b.repertoire.variations))
  const row = (key: string, title: string, value: ReactNode, onClick: () => void, small?: string, before?: ReactNode) => (
    <button type="button" className="row" key={key} onClick={onClick}>{before}<span className="san"><b>{title}</b>{small && <small>{small}</small>}</span><span>{value}</span></button>
  )
  const dot = (side: Side) => <span className={`turn ${side}`} role="img" aria-label={colour[side]} />
  const openingRow = (o: (typeof rows)[number]) => (
    <button type="button" className="opening-row" key={o.side + o.prefix.join(' ')} onClick={() => onTrain(o.side, o.prefix)} title={`Learned ${o.learned} of ${o.total}`}>
      {dot(o.side)}<b>{o.name}{o.via && <small> {o.via}</small>}</b><span className="meter" role="img" aria-label={`Learned ${o.learned} of ${o.total}`}><i style={{ width: `${(100 * o.learned) / (o.total || 1)}%` }} /></span><em>{o.due || '✓'}</em>
    </button>
  )
  const other = sides.find((s) => s.side !== next.side)!

  const repertoireList = (['w', 'b'] as const).flatMap((side) => books[side].flatMap((book, i) => {
    if (!i && !countMoves(book.repertoire.variations) && book.name === 'Main repertoire') return []
    const p = progress(book.repertoire.variations, [], side, cards, now)
    // Postotak vrijedi tek kad postoji statistika za sve pozicije.
    const known = coverage.find((c) => c.side === side && c.book === i && !c.unknown)
    const share = p.total ? Math.round((100 * p.learned) / p.total) : 0
    return (
      <button type="button" className="row rep" key={side + i} onClick={() => onSelect(side, i)}>
        {dot(side)}<span className="san"><b>{book.name}</b><small>{plural(countMoves(book.repertoire.variations), 'move', 'moves')}{known ? `, ${Math.floor(known.done * 100)}% covered` : ''}</small></span>
        <span>{p.total ? `${share}% learned` : 'empty'}</span>
        <svg className="ring" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15" /><circle cx="18" cy="18" r="15" pathLength="100" strokeDasharray={`${share} 100`} /></svg>
      </button>
    )
  }))

  return (
    <div className="home">
      <header className={sum('total') && today ? 'unseen' : undefined}>
        <h2>{empty ? 'Learn your first opening' : !sum('total') ? 'Build your repertoire' : today ? waiting(today) : 'Done for today'}</h2>
        {!sum('total') && <p>{empty ? 'Answer three questions and start with a short lesson.' : 'Open a repertoire to train it, or create a new one.'}</p>}
      </header>
      {empty && guide}
      {sum('total') > 0 && (
        <div className="start">
          <button type="button" className="primary" onClick={onReview}>{today ? `Start review · ${plural(today, 'move', 'moves')}` : 'Train now'}</button>
          <p>{today ? other.due ? `${colour[next.side]} first (${next.due} due), then ${colour[other.side]} (${other.due} due).` : `You play ${colour[next.side]}.` : daily.skipped ? 'Today’s review is skipped.' : 'You can still practise.'}
            {sum('due') > today && today > 0 ? ` ${sum('due')} waiting in total.` : ''}</p>
        </div>
      )}
      {last && (
        <section className="last">
          <h3>Lesson from your last game</h3>
          <p><b>{last.game.title?.replace(/ (1-0|0-1|1\/2-1\/2|\*)$/, '') || last.game.opening || 'Your game'}{result}.</b> {last.puzzle
            ? `Your costliest move was ${last.puzzle.played} on move ${Math.floor((last.puzzle.ply ?? 0) / 2) + 1}: about ${((last.puzzle.loss ?? 0) / 100).toFixed(1)} pawns.` : 'No big mistakes. Well played!'}</p>
          <button type="button" onClick={() => { if (last.puzzle) onFix({ ...last.puzzle, why: 'The costliest mistake from your last game.' }); else { localStorage.setItem(lastKey, last.game.id); onGames() } }}>{last.puzzle ? 'Fix it' : 'See games'}</button>
          {again && <p>It keeps happening: {kindNames[again.kind][0].toLowerCase()}, in {again.n} of your last {again.of} games. <button type="button" className="quiet" onClick={() => onPractice(kindNames[again.kind][1])}>Practise it</button></p>}
        </section>
      )}
      {!empty && <section>
        <div className="section-head"><h3>Repertoires</h3><button type="button" className="quiet" onClick={onCreate}>Add new +</button></div>
        {repertoireList}
      </section>}
      <section className="also">
        <div className="section-head"><h3>Today</h3>{sum('total') > 0 && <span title={`${plural(streak.lines, 'line', 'lines')} trained`}>{streak.days} day streak</span>}</div>
        {row('lesson', 'Daily lesson', `${lesson?.done ?? 0} of ${lesson?.puzzles.length ?? lessonSize}`, onLesson)}
        {row('play', 'Play a training game', 'Stockfish', onPlay)}
        {row('board', 'Free board', 'Open', onBoard)}
        {backupDue(Object.keys(cards).length, savedAt, now) && row('backup', 'Back up your data', 'Export', onBackup, savedAt ? `Last one: ${new Date(savedAt).toLocaleDateString('en-GB')}` : 'Only in this browser')}
      </section>
      {rows.length > 0 && (
        <section>
          <div className="section-head">
            <h3>{all ? 'All openings' : 'Openings due'}</h3>
            {rows.length > 4 && <button type="button" className="quiet" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show less' : `All ${rows.length}`}</button>}
          </div>
          {!all ? byDue.slice(0, 4).map(openingRow) : sides.map(({ side }) => {
            const own = byDue.filter((o) => o.side === side)
            return own.length > 0 && <div key={side}><h4>{books[side][0].name}</h4>{own.map(openingRow)}</div>
          })}
        </section>
      )}
      <section className="games-link">
        <div className="section-head"><h3>Your games</h3></div>
        {row('games', 'Where you leave your repertoire', deviations ?? 'Load games', onGames)}
      </section>
    </div>
  )
}
