import { Chess } from 'chess.js'
import { candidates, suggest } from './candidates'
import { analyse } from './engine'
import type { Stats } from './explorer.ts'

/** Tvoj odgovor: najigraniji potez među onima koje Stockfish drži gotovo najboljima. */
export async function chooseMove(fen: string, side: 'w' | 'b', stats: Stats | undefined, depth = 14): Promise<string | undefined> {
  const game = new Chess(fen)
  if (game.isGameOver()) return undefined
  const { lines } = await analyse(fen, depth, 5)
  const evals = Object.fromEntries(lines.map((l) => [new Chess(fen).move({ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), promotion: l.pv[0][4] }).san, l.cp]))
  return suggest(candidates(fen, side, [], stats, evals, 'popular', stats))?.san
}
