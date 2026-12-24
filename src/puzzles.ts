import { Chess } from 'chess.js'
import type { Puzzle } from './backup.ts'
import { croatian, knownFamilies } from './croatian.ts'

export const themes: [string, string][] = [
  ['mix', 'Miješano'], ['mateIn1', 'Mat u 1'], ['mateIn2', 'Mat u 2'], ['mateIn3', 'Mat u 3'], ['backRankMate', 'Mat na osnovnom redu'],
  ['fork', 'Vilica'], ['pin', 'Vezivanje'], ['skewer', 'Ražanj'], ['discoveredAttack', 'Otkriveni napad'], ['sacrifice', 'Žrtva'],
  ['hangingPiece', 'Nebranjena figura'], ['trappedPiece', 'Zarobljena figura'], ['deflection', 'Skretanje'], ['attraction', 'Privlačenje'],
  ['defensiveMove', 'Obrana'], ['quietMove', 'Tihi potez'], ['promotion', 'Promocija'], ['opening', 'Otvaranje'], ['middlegame', 'Središnjica'], ['endgame', 'Završnica'],
]

/** Lichess otvaranja u puzzlima piše bez apostrofa i s podvlakama: "King's Gambit" je Kings_Gambit. */
export const openingAngle = (name: string) => name.replace(/['’.,]/g, '').trim().replace(/\s+/g, '_')

/** Hrvatski naziv za Lichessovu oznaku otvaranja; nepoznata ostaje na engleskom. */
export const angleName = (angle: string) => croatian(knownFamilies.find((name) => openingAngle(name) === angle) ?? angle.replaceAll('_', ' '))

type Raw = { game: { pgn: string }; puzzle: { rating: number; solution: string[]; themes: string[] } }

export function toPuzzle({ game, puzzle }: Raw): Puzzle {
  const board = new Chess()
  const moves = game.pgn.split(' ').map((san) => board.move(san))
  const trail = moves.slice(-4).map((m) => ({ fen: m.before, move: m.from + m.to }))
  const [best, ...line] = puzzle.solution
  return { fen: board.fen(), best, line, played: '', last: trail.at(-1)?.move, trail, rating: puzzle.rating, themes: puzzle.themes }
}

/** Lichess težinu mjeri prema 1500, pa se bira ona najbliža tvojoj ocjeni. */
export const difficulty = (rating: number) => (rating < 1050 ? 'easiest' : rating < 1350 ? 'easier' : rating < 1650 ? 'normal' : rating < 1950 ? 'harder' : 'hardest')

export async function downloadPuzzles(angle: string, rating: number): Promise<Puzzle[]> {
  const response = await fetch(`https://lichess.org/api/puzzle/batch/${encodeURIComponent(angle)}?nb=15&difficulty=${difficulty(rating)}`)
    .catch(() => { throw new Error('Lichess nije dostupan. Provjeri internet.') })
  if (!response.ok) throw new Error(response.status === 429 ? 'Previše zahtjeva, pričekaj minutu.' : 'Za taj izbor nema zadataka.')
  const { puzzles }: { puzzles: Raw[] } = await response.json()
  if (!puzzles.length) throw new Error('Za taj izbor nema zadataka.')
  return puzzles.map(toPuzzle)
}

export type Score = { rating: number; solved: number; failed: number; streak: number }
export const scoreKey = 'linija:puzzle-score'
const fresh: Score = { rating: 1500, solved: 0, failed: 0, streak: 0 }

/** Elo ocjena; puzzle iz vlastitih partija nemaju težinu, pa mijenjaju samo brojače. */
export function nextScore(old: Score, solved: boolean, puzzleRating?: number): Score {
  const expected = puzzleRating === undefined ? 0 : 1 / (1 + 10 ** ((puzzleRating - old.rating) / 400))
  const change = puzzleRating === undefined ? 0 : Math.round((old.solved + old.failed < 20 ? 48 : 24) * (Number(solved) - expected))
  return { rating: old.rating + change, solved: old.solved + Number(solved), failed: old.failed + Number(!solved), streak: solved ? old.streak + 1 : 0 }
}

export function readScore(storage: Pick<Storage, 'getItem'>): Score {
  try {
    const saved = JSON.parse(storage.getItem(scoreKey) ?? 'null')
    return (['rating', 'solved', 'failed', 'streak'] as const).every((k) => Number.isFinite(saved?.[k])) ? saved : fresh
  } catch { return fresh }
}
