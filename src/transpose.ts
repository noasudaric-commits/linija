import { Chess } from 'chess.js'
import type { Variations } from './variations.ts'

/** Drugi redoslijedi poteza u stablu koji vode u istu poziciju. */
export function transpositions(root: Variations, path: string[]): string[][] {
  if (!path.length) return []
  const key = (game: Chess) => game.fen().split(' ').slice(0, 4).join(' ')
  const target = new Chess()
  for (const san of path) target.move(san)
  const wanted = key(target)
  const found: string[][] = []
  const game = new Chess()
  const walk = (node: Variations, line: string[]) => {
    for (const [san, next] of Object.entries(node)) {
      game.move(san)
      const here = [...line, san]
      if (key(game) === wanted && here.join(' ') !== path.join(' ')) found.push(here)
      if (here.length < path.length) walk(next, here)
      game.undo()
    }
  }
  walk(root, [])
  return found
}
