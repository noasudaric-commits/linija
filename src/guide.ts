import { starters, type Starter } from './starters.ts'
import { addLines } from './train.ts'
import type { Variations } from './variations.ts'

/** Koliko novih poteza nosi jedna lekcija i koliko se duboko u liniju ide na početku. */
export const levels = {
  new: { name: 'New to openings', about: 'A handful of first moves', moves: 4, depth: 5 },
  some: { name: 'I know a few openings', about: 'The main line and one alternative', moves: 8, depth: 8 },
  sure: { name: 'I know my openings', about: 'Longer lines, more at once', moves: 14, depth: 99 },
}
export type Level = keyof typeof levels
export const levelKey = 'linija:level'
export const readLevel = (storage: Pick<Storage, 'getItem'>): Level => { const saved = storage.getItem(levelKey) ?? ''; return Object.hasOwn(levels, saved) ? saved as Level : 'new' }

/** Gotov repertoar iz kojeg je ovaj nastao, prepoznat po nazivu. */
export const starterOf = (side: 'w' | 'b', name: string) => starters.find((s) => s.side === side && (name === s.name || name.startsWith(`${s.name} (`)))

function ownMoves(node: Variations, mine: boolean): number {
  return Object.values(node).reduce((sum, next) => sum + Number(mine) + ownMoves(next, !mine), 0)
}

/** Sljedeće linije gotovog repertoara koje još nisu u stablu: prvo kratko u širinu, zatim dublje. */
export function nextLesson(tree: Variations, starter: Starter, level: Level): { variations: Variations; moves: number } {
  const white = starter.side === 'w'
  const before = ownMoves(tree, white)
  let next = tree
  let moves = 0
  for (let depth = levels[level].depth; ; depth += 3) {
    let deeper = false
    for (const line of starter.lines) {
      const all = line.split(' ')
      const plies = white ? 2 * depth - 1 : 2 * depth
      if (all.length > plies) deeper = true
      next = addLines(next, [all.slice(0, plies).join(' ')])
      moves = ownMoves(next, white) - before
      if (moves >= levels[level].moves) return { variations: next, moves }
    }
    if (!deeper) return { variations: next, moves }
  }
}
