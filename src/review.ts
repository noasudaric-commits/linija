import { Chess } from 'chess.js'
import { puzzlesKey, type Puzzle } from './backup.ts'
import type { Eval } from './classify.ts'
import { analyse } from './engine.ts'
import { mated } from './score.ts'
import { downloadGames, habits, reviewGames, type GameReport } from './games.ts'
import { gameStat, lossAt, readStats, statsKey, version, type GameStat } from './insights.ts'
import type { Parked } from './library.ts'
import { isMe, readMe } from './me.ts'
import type { RepertoireSide } from './repertoireStorage.ts'

export function loadPuzzles(): Puzzle[] {
  try { const saved = JSON.parse(localStorage.getItem(puzzlesKey) ?? '[]'); return Array.isArray(saved) ? saved : [] } catch { return [] }
}

// Učitane partije ostaju dok je stranica otvorena, i kad prijeđeš u drugu karticu.
export const opened = { user: '', pgn: '', auto: false, mistakes: {} as Record<string, Puzzle[]> }

export const deviationsKey = 'linija:deviations'

export async function findMistakes(report: GameReport, progress: (text: string) => void, stopped: () => boolean, user: string): Promise<{ found: Puzzle[]; stat: GameStat } | null> {
  const game = new Chess()
  const fens = [game.fen()]
  const played: { fen: string; move: string }[] = []
  for (const san of report.moves) { const m = game.move(san); played.push({ fen: m.before, move: m.from + m.to + (m.promotion ?? '') }); fens.push(game.fen()) }
  const evals: Eval[] = []
  for (const [i, fen] of fens.entries()) {
    if (stopped()) return null
    progress(`move ${Math.ceil(i / 2)}/${Math.ceil(fens.length / 2)}`)
    const position = new Chess(fen)
    evals.push(position.isGameOver()
      ? { cp: position.isCheckmate() ? -mated : 0, best: '' }
      : await analyse(fen, 11).then(({ cp, best, lines }) => ({ cp, best, pv: lines[0]?.pv })))
  }
  const found = report.moves.flatMap((san, i): Puzzle[] => {
    const mine = (i % 2 === 0) === (report.color === 'w')
    const loss = lossAt(evals, i)
    return mine && loss >= 150 ? [{ fen: fens[i], best: evals[i].best, played: san, trail: played.slice(Math.max(0, i - 4), i), last: played[i - 1]?.move, loss, ply: i, game: report.id }] : []
  })
  return { found, stat: gameStat(report, user, fens, evals) }
}

/** Sprema rezultat jedne partije odmah, pa prekid ne gubi već napravljeno. */
export function saveReview({ found, stat }: { found: Puzzle[]; stat: GameStat }) {
  opened.mistakes = { ...opened.mistakes, [stat.id]: found }
  localStorage.setItem(statsKey, JSON.stringify([stat, ...readStats(localStorage).filter((g) => g.id !== stat.id)].slice(0, 300)))
  localStorage.setItem(puzzlesKey, JSON.stringify([...found, ...loadPuzzles().filter((p) => !found.some((f) => f.fen === p.fen))].slice(0, 200)))
}

/** Partije koje još nisu analizirane, najnovije prve. */
export const unseen = (reports: GameReport[], stats: GameStat[]) => {
  const done = new Set(stats.filter((g) => g.v === version).map((g) => g.id))
  return reports.filter((r) => !done.has(r.id)).sort((a, b) => b.day.localeCompare(a.day))
}

let halted = false
let running = false
export const stopReview = () => { halted = true }
export const isReviewing = () => running

/** Prati samo potvrđena vlastita imena: dohvati partije i analizira do `max` novih, jednu po jednu. */
export async function reviewMine(books: Record<RepertoireSide, Parked[]>, max: number, progress: (text: string) => void, refresh: () => void) {
  if (running) return 0
  running = true
  halted = false
  let count = 0
  let turns = 0
  try {
    for (const me of readMe(localStorage)) {
      progress('Checking for new games…')
      const pgn = await downloadGames(me.site, me.user)
      if (halted) break
      if (!opened.user || isMe([me], opened.user)) { opened.user = me.user; opened.pgn = pgn; opened.auto = true }
      const reports = reviewGames(pgn, me.user, books)
      localStorage.setItem(deviationsKey, String(turns += habits(reports, 'you').length))
      refresh()
      const list = unseen(reports, readStats(localStorage)).slice(0, max - count)
      for (const [i, report] of list.entries()) {
        const result = await findMistakes(report, () => progress(`Analysing new games: ${i + 1}/${list.length}`), () => halted, me.user.toLowerCase())
        if (!result) break
        saveReview(result)
        count++
      }
      if (halted) break
    }
  } finally {
    running = false
    if (count) refresh()
  }
  return count
}
