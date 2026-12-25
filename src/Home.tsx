import { useState, type ReactNode } from 'react'
import { Chess } from 'chess.js'
import { lastKey, lastLesson, repeated } from './last.ts'
import { readMe } from './me.ts'
import { kindNames, readStats } from './insights.ts'
import { loadPuzzles } from './review'
import type { Puzzle } from './backup'
import { lessonSize, readLesson } from './lesson.ts'
import { openingLines } from './lines.ts'
import { openings } from './openings'
import { epd } from './explorer'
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
  onTrain: (side: Side, path: string[]) => void
  guide: ReactNode; onCreate: () => void; onBoard: () => void; onGames: () => void; onLesson: () => void; onSelect: (side: Side, book: number, path?: string[]) => void
  books: Record<Side, Parked[]>
}

const waiting = (n: number) => `${plural(n, 'position', 'positions')} to review`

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

function Ring({ part }: { part: number }) {
  return (
    <svg className="ring" viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="15" /><circle cx="18" cy="18" r="15" pathLength="100" strokeDasharray={`${part * 100} 100`} />
    </svg>
  )
}

export default function Home({ repertoires, cards, now, daily, limit, savedAt, onBackup, onFix, onPractice, books, onTrain, guide, onCreate, onBoard, onGames, onLesson, onSelect }: Props) {
  const sides = (['w', 'b'] as const).map((side) => ({ side, ...progress(repertoires[side].variations, [], side, cards, now) }))
  const sum = (key: 'total' | 'learned' | 'due') => sides[0][key] + sides[1][key]
  const today = quota(sum('due'), daily, limit)
  const next = [...sides].sort((a, b) => b.due - a.due)[0]
  const streak = readStreak()
  const [coverage] = useState(() => readCoverage(books))
  const [lesson] = useState(() => readLesson(localStorage, new Date()))
  const [deviations] = useState(() => localStorage.getItem('linija:deviations'))
  const openingsBySide = sides.flatMap(({ side }) => openingLines(repertoires[side].variations).map((group) => {
    // Zajednički početak svih linija otvaranja.
    let prefix = group.lines[0].path
    for (const { path } of group.lines) prefix = prefix.filter((san, i) => path.slice(0, i + 1).join(' ') === prefix.slice(0, i + 1).join(' ') && san === path[i])
    // Vježba kreće od poteza kojim otvaranje dobiva ime, a ne s kraja linije.
    const game = new Chess()
    const named = group.lines[0].path.findIndex((san) => { game.move(san); return openings[epd(game.fen())]?.split(':')[0] === group.name })
    prefix = prefix.slice(0, Math.min(prefix.length, named + 1))
    const stats = progress(continuations(repertoires[side].variations, prefix), prefix, side, cards, now)
    return { side, prefix, name: group.name, count: group.lines.length, ...stats }
  }))

  const [last] = useState(() => lastLesson(readStats(localStorage), readMe(localStorage), loadPuzzles(), localStorage.getItem(lastKey)))
  const [again] = useState(() => last && repeated(readStats(localStorage), readMe(localStorage), last.game))
  const result = last && (last.game.score === null ? '' : last.game.score === 1 ? ', won' : last.game.score ? ', drawn' : ', lost')
  const empty = [...books.w, ...books.b].every((b) => !countMoves(b.repertoire.variations))
  const row = (key: string, title: string, small: string, value: ReactNode, onClick: () => void, before?: ReactNode) => (
    <button type="button" className="row" key={key} onClick={onClick}>{before}<span className="san"><b>{title}</b><small>{small}</small></span><span>{value}</span></button>
  )

  return (
    <div className="home">
      <header>
        <h2>{empty ? 'Learn your first opening' : !sum('total') ? 'Build your repertoire' : today ? waiting(today) : 'Done for today'}</h2>
        <p>{sum('total') ? `Day streak: ${streak.days}. Lines trained: ${streak.lines}.` : empty ? 'Answer three questions and start with a short lesson.' : 'Open a repertoire to train it, or create a new one.'}</p>
      </header>
      {empty && guide}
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
        <h3>Repertoires</h3>
        {(['w', 'b'] as const).flatMap((side) => books[side].flatMap((book, i) => {
          if (!i && !countMoves(book.repertoire.variations) && book.name === 'Main repertoire') return []
          const p = progress(book.repertoire.variations, [], side, cards, now)
          // Postotak vrijedi tek kad postoji statistika za sve pozicije.
          const known = coverage.find((c) => c.side === side && c.book === i && !c.unknown)
          const learned = p.total ? `${Math.round((100 * p.learned) / p.total)}% learned` : 'empty'
          return row(side + i, book.name, `${side === 'w' ? 'White' : 'Black'}, ${plural(countMoves(book.repertoire.variations), 'move', 'moves')}${known ? `, ${learned}` : ''}`,
            known ? `${Math.floor(known.done * 100)}% covered` : learned, () => onSelect(side, i), <Ring part={known ? known.done : p.learned / (p.total || 1)} />)
        }))}
        {row('new', 'Create repertoire', 'For White or Black', '', onCreate)}
      </section>}
      <section>
        <h3>Today</h3>
        {sum('total') > 0 && row('due', 'Review moves', `Learned ${sum('learned')} of ${sum('total')}${sum('due') > today ? `, ${sum('due')} waiting in total` : ''}`, daily.skipped ? 'skipped' : today, () => onTrain(next.side, []))}
        {row('games', 'Where you leave your repertoire', deviations === null ? 'Load your games to find out' : 'Places in your games where you played something else', deviations ?? 'Load', onGames)}
        {row('lesson', 'Daily lesson', 'Your mistakes and puzzles from your openings', `${lesson?.done ?? 0} of ${lesson?.puzzles.length ?? lessonSize}`, onLesson)}
        {backupDue(Object.keys(cards).length, savedAt, now) && row('backup', 'Save a backup', savedAt ? `Last one: ${new Date(savedAt).toLocaleDateString('en-GB')}` : 'Your data is only in this browser', 'Export', onBackup)}
      </section>
      <section>
        <h3>Free board</h3>
        {row('board', 'Play both sides', 'Try ideas or set up your own position', 'Open', onBoard)}
      </section>
      {openingsBySide.length > 0 && (
        <section>
          <h3>Openings</h3>
          {openingsBySide.map((o) => row(o.side + o.name, o.name, `${o.side === 'w' ? 'White' : 'Black'}, learned ${o.learned} of ${o.total}`, o.due ? `${o.due} due` : 'Repeat', () => onTrain(o.side, o.prefix)))}
        </section>
      )}
      {sum('total') > 0 && <div className="dock"><button type="button" className="primary" onClick={() => onTrain(next.side, [])}>Train now</button></div>}
    </div>
  )
}
