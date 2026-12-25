import { Chess } from 'chess.js'
import { epd } from './explorer.ts'
import { openings } from './openings.ts'

type Played = { moves: string[]; score: number | null }
export type GameLine = { path: string[]; n: number; score: number; name: string }

/** Linije koje stvarno igraš: tvoj najčešći potez u svakoj poziciji i protivnikovi odgovori koji se ponavljaju. */
export function gameLines(games: Played[], side: 'w' | 'b', depth = 8): GameLine[] {
  const min = Math.max(2, Math.ceil(games.length * 0.01))
  const longest = side === 'w' ? 2 * depth - 1 : 2 * depth
  const found: GameLine[] = []
  const points = (list: Played[]) => list.reduce((sum, g) => sum + (g.score ?? 0.5), 0) / list.length
  const split = (list: Played[], ply: number) => {
    const groups = new Map<string, Played[]>()
    for (const g of list) if (g.moves[ply]) groups.set(g.moves[ply], [...(groups.get(g.moves[ply]) ?? []), g])
    return [...groups].filter(([, l]) => l.length >= min).sort((a, b) => b[1].length - a[1].length || points(b[1]) - points(a[1]))
  }
  const mine = (list: Played[], path: string[]): boolean => {
    const best = split(list, path.length)[0]
    if (!best) return false
    const next = [...path, best[0]]
    if (!theirs(best[1], next)) found.push({ path: next, n: best[1].length, score: points(best[1]), name: nameOf(next) })
    return true
  }
  const theirs = (list: Played[], path: string[]): boolean => path.length < longest &&
    split(list, path.length).map(([san, l]) => mine(l, [...path, san])).some(Boolean)
  if (side === 'w') mine(games, [])
  else theirs(games, [])
  return found.sort((a, b) => b.n - a.n)
}

function nameOf(path: string[]) {
  const game = new Chess()
  return path.reduce((name, san) => { game.move(san); return openings[epd(game.fen())] ?? name }, 'Other')
}
