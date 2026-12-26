import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'

export type Kind = 'missedMate' | 'allowedMate' | 'hanging' | 'missedFork' | 'missedPin' | 'missedDiscovery' | 'badTrade' | 'missedCapture' | 'lostMaterial' | 'thrown' | 'other'
/** Ocjena iz perspektive strane na potezu i Stockfishova glavna linija. */
export type Eval = { cp: number; best: string; pv?: string[] }

export const worth: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const other = (color: Color): Color => (color === 'w' ? 'b' : 'w')

/** Odigrava liniju dok je ispravna; Stockfish je zna prekinuti. */
export function follow(fen: string, pv: string[]): Move[] {
  const game = new Chess(fen)
  const moves: Move[] = []
  for (const uci of pv.slice(0, 8)) {
    try { moves.push(game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })) } catch { break }
  }
  return moves
}

/** Materijalni dobitak strane koja započinje liniju. Zadnje uzimanje broji se samo ako se figura ne može vratiti. */
export function gain(moves: Move[]): number {
  const end = moves.at(-1)
  const open = moves.length % 2 && moves.length > 1 && end?.captured && new Chess(end.after).moves({ verbose: true }).some((m) => m.to === end.to)
  const line = open ? moves.slice(0, -1) : moves
  return line.reduce((sum, m, i) => sum + (i % 2 ? -1 : 1) * ((m.captured ? worth[m.captured] : 0) + (m.promotion ? worth[m.promotion] - 1 : 0)), 0)
}

function targets(game: Chess, from: Square, enemy: Color) {
  return game.board().flat().filter((p) => p && p.color === enemy && p.type !== 'p' && game.attackers(p.square, other(enemy)).includes(from)).map((p) => p!)
}

const steps = (from: string, to: string) => {
  const dx = to.charCodeAt(0) - from.charCodeAt(0)
  const dy = Number(to[1]) - Number(from[1])
  return dx && dy && Math.abs(dx) !== Math.abs(dy) ? null : [Math.sign(dx), Math.sign(dy)]
}

/** Prva figura na zraci iza zadanog polja. */
function behind(game: Chess, from: Square, over: Square) {
  const step = steps(from, over)
  if (!step) return undefined
  for (let x = over.charCodeAt(0) + step[0], y = Number(over[1]) + step[1]; x >= 97 && x <= 104 && y >= 1 && y <= 8; x += step[0], y += step[1]) {
    const square = `${String.fromCharCode(x)}${y}` as Square
    const piece = game.get(square)
    if (piece) return { ...piece, square }
  }
  return undefined
}

/** Taktika u najboljoj liniji; vrijedi samo ako ta linija doista osvaja materijal. */
export function tactic(fen: string, moves: Move[]): Kind | null {
  const [first, , second] = moves
  if (!first || gain(moves) < 2) return null
  const game = new Chess(fen)
  game.move(first.san)
  const enemy = other(first.color)
  const taken = moves.filter((m, i) => i % 2 === 0 && i > 0 && m.captured)
  if (second?.captured) {
    // Vilica: ista figura napada barem dvije mete i sljedećim potezom uzima jednu od njih.
    const hit = targets(game, first.to, enemy).filter((p) => worth[p.type] > worth[first.promotion ?? first.piece] || !game.attackers(p.square, enemy).length)
    if (second.from === first.to && hit.length >= 2 && hit.some((p) => p.square === second.to)) return 'missedFork'
    // Otkriveni napad: uzima druga figura, kojoj je prvi potez otvorio put.
    if (second.from !== first.to && ['b', 'r', 'q'].includes(second.piece) && !new Chess(fen).attackers(second.to, first.color).includes(second.from) &&
      game.attackers(second.to, first.color).includes(second.from)) return 'missedDiscovery'
  }
  if (['b', 'r', 'q'].includes(first.piece)) {
    // Vezivanje: iza napadnute figure stoji vrjednija, a napadnuta u liniji doista padne.
    const pinned = targets(game, first.to, enemy).find((p) => { const back = behind(game, first.to, p.square); return p.type !== 'k' && back?.color === enemy && worth[back.type] > worth[p.type] })
    if (pinned && taken.some((m) => m.to === pinned.square)) return 'missedPin'
  }
  return null
}

/** Naziv pogreške; svaku oznaku potvrđuje ocjena ili Stockfishova linija. */
export function classify(before: string, after: string, mine: Eval, reply: Eval): Kind {
  if (mine.cp >= 10000) return 'missedMate'
  if (reply.cp >= 10000) return 'allowedMate'
  const best = follow(before, mine.pv ?? [mine.best])
  const answer = follow(after, reply.pv ?? [reply.best])
  const [hit] = answer
  const lost = gain(answer)
  const played = new Chess(before).moves({ verbose: true }).find((m) => m.after.split(' ').slice(0, 4).join(' ') === after.split(' ').slice(0, 4).join(' '))
  // Loša izmjena: uzeo si figuru, a protivnik na istom polju vraća više nego što si dobio.
  if (played?.captured && played.captured !== 'p' && hit?.captured && hit.to === played.to && lost - worth[played.captured] >= 1) return 'badTrade'
  if (hit?.captured && hit.captured !== 'p' && lost >= 2 && (!played?.captured || lost - worth[played.captured] >= 2) &&
    (worth[hit.captured] > worth[hit.piece] || !new Chess(hit.after).moves({ verbose: true }).some((m) => m.to === hit.to))) return 'hanging'
  const missed = tactic(before, best)
  if (missed) return missed
  if (gain(best) >= 2) return 'missedCapture'
  if (lost - (played?.captured ? worth[played.captured] : 0) >= 2) return 'lostMaterial'
  if (mine.cp >= 200 && reply.cp > -100) return 'thrown'
  return 'other'
}
