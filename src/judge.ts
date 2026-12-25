import { Chess } from 'chess.js'
import { analyse } from './engine'
import { mated } from './score.ts'

/** Uspoređuje odigrani potez s potezom iz repertoara. */
export async function judge(fen: string, played: string, expected: string) {
  const after = async (san: string) => {
    const game = new Chess(fen)
    game.move(san)
    if (game.isGameOver()) return { cp: game.isCheckmate() ? -mated : 0, reply: '' }
    const { cp, best } = await analyse(game.fen(), 12)
    const reply = game.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san
    return { cp, reply }
  }
  const mine = await after(played)
  const book = await after(expected)
  // Ocjene su iz protivnikove perspektive: veći broj je za tebe lošiji.
  return { good: mine.cp - book.cp <= 50, reply: mine.reply }
}
