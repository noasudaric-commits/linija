import { games, type Stats } from './explorer.ts'
import type { Variations } from './variations.ts'

export type Gap = { path: string[]; reply: string; reach: number }

/** Potpunost: udio partija u kojima imaš odgovor dok je pozicija češća od 1 u `goal` partija. */
export function analyseCoverage(root: Variations, side: 'w' | 'b', statsFor: (path: string[]) => Stats | undefined, goal: number) {
  const gaps: Gap[] = []
  const missing: string[][] = []
  const walk = (node: Variations, path: string[], reach: number): number => {
    if (reach < 1 / goal) return 1
    if ((path.length % 2 === 0) === (side === 'w')) {
      const moves = Object.entries(node)
      return moves.reduce((sum, [san, next]) => sum + walk(next, [...path, san], reach), 0) / (moves.length || 1)
    }
    const stats = statsFor(path)
    if (!stats) { missing.push(path); return 0 }
    // Poziciju koju nitko nije igrao nema tko ni pogoditi.
    if (!games(stats)) return 1
    let done = 1
    for (const move of stats.moves) {
      const share = games(move) / games(stats)
      const child = node[move.san]
      if (child && Object.keys(child).length) done -= share * (1 - walk(child, [...path, move.san], reach * share))
      else if (reach * share >= 1 / goal) {
        done -= share
        gaps.push({ path, reply: move.san, reach: reach * share })
      }
    }
    return Math.max(0, done)
  }
  const done = Object.keys(root).length ? walk(root, [], 1) : 0
  return { done, unknown: missing.length, missing, gaps: gaps.sort((a, b) => b.reach - a.reach) }
}
