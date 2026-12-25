import { Chess, type Move } from 'chess.js'

/** Vlastita provedba javno opisanih pravila (support.chess.com 8572705 i članak „How To Play A Brilliant Move”). */
const worth: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

const takes = (game: Chess, square?: string) => game.moves({ verbose: true }).filter((m) => m.captured && (!square || m.to === square))
const cheapest = (moves: Move[]) => moves.reduce((a, b) => (worth[b.piece] < worth[a.piece] ? b : a))

/** Dobitak strane na potezu ako na polju redom uzimaju najjeftinije figure; nitko ne mora nastaviti. */
function exchange(game: Chess, square: string): number {
  const captures = takes(game, square)
  if (!captures.length) return 0
  const move = game.move(cheapest(captures))
  const gain = worth[move.captured!] + (move.promotion ? worth[move.promotion] - 1 : 0) - exchange(game, square)
  game.undo()
  return Math.max(0, gain)
}

/** Najviše što strana na potezu odmah osvaja; `skip` izostavlja pješake. */
function loot(game: Chess, skip = false): { gain: number; square: string } {
  let best = { gain: 0, square: '' }
  for (const square of new Set(takes(game).filter((m) => !skip || m.captured !== 'p').map((m) => m.to))) {
    const gain = exchange(game, square)
    if (gain > best.gain) best = { gain, square }
  }
  return best
}

/** Ostaje li nakon poteza figura koju protivnik osvaja. `game` je pozicija nakon poteza. */
function gives(game: Chess, captured?: string): { gain: number; net: number; square: string } | null {
  const { gain, square } = loot(game, true)
  const net = gain - (captured ? worth[captured] : 0)
  if (net >= 2) return { gain, net, square }
  // Figura za dva pješaka također je žrtva, iako je razlika manja.
  return net >= 1 && (!captured || captured === 'p') && cheapest(takes(game, square)).piece === 'p' ? { gain, net, square } : null
}

/** Koliko materijala potez nudi: figura koju protivnik može uzeti, umanjena za ono što je potez sam uzeo. */
export function offered(fen: string, san: string): number {
  const game = new Chess(fen)
  const move = game.move(san)
  if (game.isGameOver() || move.promotion) return 0
  const given = gives(game, move.captured)
  if (!given) return 0
  // Izmjena na dva polja nije žrtva: nakon uzimanja odmah uzimam jednako vrijedno.
  game.move(cheapest(takes(game, given.square)))
  const back = game.isGameOver() ? 0 : loot(game).gain
  return back >= given.gain ? 0 : given.net
}

/** Žrtva figure ili kvalitete svojom voljom: postojao je i potez koji ne gubi materijal. */
export function isSacrifice(fen: string, san: string): boolean {
  if (!offered(fen, san)) return false
  return new Chess(fen).moves({ verbose: true }).some((m) => {
    if (m.san === san || m.promotion) return false
    const game = new Chess(m.after)
    return !game.isGameOver() && !gives(game, m.captured)
  })
}

/** Uzimanje nebranjene ili vrjednije figure svatko vidi, pa ne može biti „Great”. */
export function isFreeCapture(fen: string, san: string): boolean {
  const game = new Chess(fen)
  const move = game.moves({ verbose: true }).find((m) => m.san === san)
  return move?.captured !== undefined && exchange(game, move.to) >= Math.max(2, worth[move.captured] - 1)
}

/** Završnica kao na Lichessu: najviše šest figura osim kraljeva i pješaka. */
export const isEndgame = (fen: string) => (fen.split(' ')[0].match(/[nbrq]/gi) ?? []).length <= 6
