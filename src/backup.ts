import { validateFen } from 'chess.js'
import { readRetries, retryKey, type Retries } from './personal.ts'
import { readStats, statsKey, type GameStat } from './insights.ts'
import { lessonKey, type Lesson } from './lesson.ts'
import { readScore, scoreKey, type Score } from './puzzles.ts'
import type { Streak } from './streak.ts'

export const puzzlesKey = 'linija:puzzles'
export const streakKey = 'linija:streak'
export const backupKey = 'linija:backup'

/** Podsjetnik tek kad ima što izgubiti: deset uvježbanih pozicija i dva tjedna bez kopije. */
export const backupDue = (cards: number, savedAt: number, now: number) => cards >= 10 && now - savedAt > 14 * 86_400_000

export type Puzzle = {
  fen: string; best: string; played: string
  /** Gubitak u centipješacima i broj poteza, za puzzle iz tvojih partija. */
  loss?: number; ply?: number; game?: string
  /** Nastavak rješenja, ocjena i teme, za puzzle s Lichessa. */
  line?: string[]; rating?: number; themes?: string[]
  /** Potez koji je doveo do pozicije i strana koja rješava. */
  last?: string; me?: 'w' | 'b'
  /** Zadnji potezi prije zadatka, za računanje na mirnoj ploči. */
  trail?: { fen: string; move: string }[]
  /** Zašto je zadatak odabran baš tebi. */
  why?: string
}
export type Extras = { puzzles?: Puzzle[]; streak?: Streak; score?: Score; lesson?: Lesson; analysis?: GameStat[]; retry?: Retries }

const isMove = (m: unknown) => typeof m === 'string' && /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)

export function isPuzzle(p: Partial<Puzzle> | null): p is Puzzle {
  return typeof p?.fen === 'string' && validateFen(p.fen).ok && typeof p.played === 'string' &&
    isMove(p.best) && (p.line === undefined || (Array.isArray(p.line) && p.line.every(isMove))) &&
    (p.trail === undefined || (Array.isArray(p.trail) && p.trail.every((t) => validateFen(String(t?.fen)).ok && isMove(t.move))))
}

/** Puzzle i niz dana iz kopije. Ono čega nema ili nije ispravno izostaje, pa postojeći podaci ostaju. */
export function parseExtras(backup: string): Extras {
  const { puzzles, streak, score, lesson, analysis, retry } = JSON.parse(backup) ?? {}
  const extras: Extras = {}
  if (Array.isArray(puzzles) && puzzles.length && puzzles.every(isPuzzle)) extras.puzzles = puzzles
  if (typeof streak?.day === 'string' && Number.isFinite(streak.days) && Number.isFinite(streak.lines)) extras.streak = streak
  if (score) {
    const valid = readScore({ getItem: () => JSON.stringify(score) })
    if (valid.solved + valid.failed) extras.score = valid
  }
  if (typeof lesson?.day === 'string' && Number.isInteger(lesson.done) && Array.isArray(lesson.puzzles) && lesson.puzzles.length && lesson.puzzles.every(isPuzzle)) extras.lesson = lesson
  const stats = analysis ? readStats({ getItem: () => JSON.stringify(analysis) }) : []
  if (stats.length) extras.analysis = stats
  const again = retry ? readRetries({ getItem: () => JSON.stringify(retry) }, isPuzzle) : {}
  if (Object.keys(again).length) extras.retry = again
  return extras
}

export function readExtras(storage: Pick<Storage, 'getItem'>): Extras {
  const read = (key: string): unknown => { try { return JSON.parse(storage.getItem(key) ?? 'null') } catch { return null } }
  return parseExtras(JSON.stringify({ puzzles: read(puzzlesKey), streak: read(streakKey), score: read(scoreKey), lesson: read(lessonKey), analysis: read(statsKey), retry: read(retryKey) }))
}
