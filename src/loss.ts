import { Chess } from 'chess.js'
import { analyse } from './engine'
import { mated } from './score.ts'

const losses = new Map<string, number>()

/** Koliko potez gubi prema najboljem, u centipješacima. */
export async function lossOf(path: string[], san: string) {
  const key = [...path, san].join(' ')
  const known = losses.get(key)
  if (known !== undefined) return known
  const game = new Chess()
  for (const m of path) game.move(m)
  const best = (await analyse(game.fen(), 13)).cp
  game.move(san)
  const after = game.isCheckmate() ? -mated : game.isGameOver() ? 0 : (await analyse(game.fen(), 13)).cp
  const loss = Math.min(1000, Math.max(0, best + after))
  losses.set(key, loss)
  return loss
}
