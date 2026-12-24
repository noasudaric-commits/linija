import { useState, type ReactNode } from 'react'
import { Chess } from 'chess.js'
import { lastKey, lastLesson, repeated } from './last.ts'
import { readMe } from './me.ts'
import { kindNames, readStats } from './insights.ts'
import { loadPuzzles } from './review'
import type { Puzzle } from './backup'
import { lessonSize, readLesson } from './lesson.ts'
import { moveText, openingLines } from './lines.ts'
import { openings } from './openings'
import { epd } from './explorer'
import { backupDue, streakKey } from './backup'
import { progress, quota, type Cards, type Daily } from './schedule'
import { croatian, plural } from './croatian'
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
  onStart: () => void; onGames: () => void; onLesson: () => void; onSelect: (side: Side, book: number, path?: string[]) => void
  books: Record<Side, Parked[]>
}

const waiting = (n: number) => plural(n, 'pozicija čeka ponavljanje', 'pozicije čekaju ponavljanje', 'pozicija čeka ponavljanje')

function readStreak(): { days: number; lines: number } {
  try { return JSON.parse(localStorage.getItem(streakKey) ?? 'null') ?? { days: 0, lines: 0 } } catch { return { days: 0, lines: 0 } }
}

/** Pokrivenost i najveće rupe iz već preuzete statistike; repertoar bez podataka se izostavlja. */
function readCoverage(books: Record<Side, Parked[]>) {
  let cache: Record<string, Stats> = {}
  try { cache = JSON.parse(localStorage.getItem('linija:stats') ?? '{}') ?? {} } catch { /* nema statistike */ }
  const filter = readToken() ? readFilter(localStorage.getItem('linija:filter')) : null
  const at = (path: string[]) => { const game = new Chess(); for (const san of path) game.move(san); return game.fen() }
  return (['w', 'b'] as const).flatMap((side) => books[side].flatMap(({ repertoire }, book) => {
    let seen = 0
    const { done, unknown, gaps } = analyseCoverage(repertoire.variations, side, (path) => { const s = cache[statsKey(filter, at(path))]; if (s) seen++; return s }, readGoal(localStorage))
    return seen ? [{ side, book, done, unknown, gap: gaps[0] }] : []
  }))
}

function Ring({ part }: { part: number }) {
  return (
    <svg className="ring" viewBox="0 0 36 36" aria-hidden="true">
      <circle cx="18" cy="18" r="15" /><circle cx="18" cy="18" r="15" pathLength="100" strokeDasharray={`${part * 100} 100`} />
    </svg>
  )
}

export default function Home({ repertoires, cards, now, daily, limit, savedAt, onBackup, onFix, onPractice, books, onTrain, onStart, onGames, onLesson, onSelect }: Props) {
  const sides = (['w', 'b'] as const).map((side) => ({ side, ...progress(repertoires[side].variations, [], side, cards, now) }))
  const sum = (key: 'total' | 'learned' | 'due') => sides[0][key] + sides[1][key]
  const today = quota(sum('due'), daily, limit)
  const next = [...sides].sort((a, b) => b.due - a.due)[0]
  const streak = readStreak()
  const [coverage] = useState(() => readCoverage(books))
  const worst = coverage.filter((c) => c.gap).sort((a, b) => b.gap.reach - a.gap.reach)[0]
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
  const result = last && (last.game.score === null ? '' : last.game.score === 1 ? ', pobjeda' : last.game.score ? ', remi' : ', poraz')
  const row = (key: string, title: string, small: string, value: ReactNode, onClick: () => void, before?: ReactNode) => (
    <button type="button" className="row" key={key} onClick={onClick}>{before}<span className="san"><b>{title}</b><small>{small}</small></span><span>{value}</span></button>
  )

  return (
    <div className="home">
      <header>
        <h2>{!sum('total') ? 'Napravi svoj repertoar' : today ? waiting(today) : 'Za danas si gotov'}</h2>
        <p>{sum('total') ? `Dana zaredom: ${streak.days}. Odvježbanih linija: ${streak.lines}.` : 'Kreni s gotovim linijama ili ih složi sam, potez po potez.'}</p>
      </header>
      {last && (
        <section className="last">
          <h3>Lekcija iz zadnje partije</h3>
          <p><b>{last.game.title?.replace(/ (1-0|0-1|1\/2-1\/2|\*)$/, '') || croatian(last.game.opening) || 'Tvoja partija'}{result}.</b> {last.puzzle
            ? `Najskuplji je bio potez ${last.puzzle.played} u ${Math.floor((last.puzzle.ply ?? 0) / 2) + 1}. potezu: oko ${((last.puzzle.loss ?? 0) / 100).toFixed(1).replace('.', ',')} pješaka.` : 'Bez veće pogreške. Bravo!'}</p>
          <button type="button" onClick={() => { if (last.puzzle) onFix({ ...last.puzzle, why: 'Najskuplja pogreška iz tvoje zadnje partije.' }); else { localStorage.setItem(lastKey, last.game.id); onGames() } }}>{last.puzzle ? 'Ispravi' : 'Pogledaj partije'}</button>
          {again && <p>Ponavlja se: {kindNames[again.kind][0].toLowerCase()}, u {again.n} od zadnjih {again.of} partija. <button type="button" className="quiet" onClick={() => onPractice(kindNames[again.kind][1])}>Vježbaj to</button></p>}
        </section>
      )}
      <section>
        <h3>Repertoari</h3>
        {(['w', 'b'] as const).flatMap((side) => books[side].map((book, i) => {
          const p = progress(book.repertoire.variations, [], side, cards, now)
          // Postotak vrijedi tek kad postoji statistika za sve pozicije.
          const known = coverage.find((c) => c.side === side && c.book === i && !c.unknown)
          const learned = p.total ? `naučeno ${Math.round((100 * p.learned) / p.total)}%` : 'prazan'
          return row(side + i, book.name, `${side === 'w' ? 'Bijeli' : 'Crni'}, ${plural(countMoves(book.repertoire.variations), 'potez', 'poteza', 'poteza')}${known ? `, ${learned}` : ''}`,
            known ? `pokriveno ${Math.floor(known.done * 100)}%` : learned, () => onSelect(side, i), <Ring part={known ? known.done : p.learned / (p.total || 1)} />)
        }))}
      </section>
      <section>
        <h3>Danas</h3>
        {sum('total') > 0 && row('due', 'Ponovi poteze', `Naučeno ${sum('learned')} od ${sum('total')}${sum('due') > today ? `, ukupno čeka ${sum('due')}` : ''}`, daily.skipped ? 'preskočeno' : today, () => onTrain(next.side, []))}
        {row('games', 'Skretanja iz partija', deviations === null ? 'Učitaj partije i vidi gdje skrećeš' : 'Mjesta na kojima si odstupio od repertoara', deviations ?? 'Učitaj', onGames)}
{row('lesson', 'Dnevna lekcija', 'Tvoje pogreške i zadaci iz tvojih otvaranja', `${lesson?.done ?? 0} od ${lesson?.puzzles.length ?? lessonSize}`, onLesson)}
        {backupDue(Object.keys(cards).length, savedAt, now) && row('backup', 'Spremi sigurnosnu kopiju', savedAt ? `Zadnja je od ${new Date(savedAt).toLocaleDateString('hr')}` : 'Podaci su samo u ovom pregledniku', 'Izvezi', onBackup)}
        {worst && row('gap', 'Najveća rupa', `${worst.side === 'w' ? 'Bijeli' : 'Crni'}, ${worst.gap.path.length ? `nakon ${moveText(worst.gap.path)}` : 'na prvom potezu'}, otprilike svaka ${Math.round(1 / worst.gap.reach)}. partija`, <mark>{worst.gap.reply}</mark>, () => onSelect(worst.side, worst.book, worst.gap.path))}
      </section>
      {openingsBySide.length > 0 && (
        <section>
          <h3>Otvaranja</h3>
          {openingsBySide.map((o) => row(o.side + o.name, croatian(o.name), `${o.side === 'w' ? 'Bijeli' : 'Crni'}, naučeno ${o.learned} od ${o.total}`, o.due ? `Vježbaj ${o.due}` : 'Ponovi', () => onTrain(o.side, o.prefix)))}
        </section>
      )}
      <div className="dock">{sum('total')
        ? <button type="button" className="primary" onClick={() => onTrain(next.side, [])}>Vježbaj sada</button>
        : <button type="button" className="primary" onClick={onStart}>Dodaj početne linije</button>}</div>
    </div>
  )
}
