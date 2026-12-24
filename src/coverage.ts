import { games, type Stats } from './explorer.ts'
import type { Variations } from './variations.ts'

export const goals = [25, 50, 100, 200]
export const goalKey = 'linija:goal'
export const readGoal = (storage: Pick<Storage, 'getItem'>) => { const saved = Number(storage.getItem(goalKey)); return goals.includes(saved) ? saved : 100 }

export type Gap = { path: string[]; reply: string; reach: number }

/** Potpunost: udio partija u kojima imaš odgovor dok je pozicija češća od 1 u `goal` partija. */
export function analyseCoverage(root: Variations, side: 'w' | 'b', statsFor: (path: string[]) => Stats | undefined, goal: number, fromEmpty = false) {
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
  const done = Object.keys(root).length || (fromEmpty && side === 'b') ? walk(root, [], 1) : 0
  return { done, unknown: missing.length, missing, gaps: gaps.sort((a, b) => b.reach - a.reach) }
}

export type Branch = { path: string[]; gaps: number; missing: number }

/** Grane po prvom protivnikovu potezu. Grana je gotova kad u njoj nema ni rupa ni nepoznatih pozicija. */
export function branches(root: Variations, side: 'w' | 'b', { gaps, missing }: { gaps: Gap[]; missing: string[][] }): Branch[] {
  const paths = side === 'b' ? Object.keys(root).map((san) => [san]) : Object.entries(root).flatMap(([first, replies]) => Object.keys(replies).map((san) => [first, san]))
  return paths.map((path) => ({ path, ...under(path, gaps, missing) }))
}

/** Rupe i nepoznate pozicije ispod zadanog puta. */
export function under(path: string[], gaps: Gap[], missing: string[][]) {
  const inside = (other: string[]) => path.every((san, i) => other[i] === san)
  return { gaps: gaps.filter((g) => inside([...g.path, g.reply])).length, missing: missing.filter(inside).length }
}
