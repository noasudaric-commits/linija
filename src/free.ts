import { Chess, validateFen, DEFAULT_POSITION, type Color, type PieceSymbol, type Square } from 'chess.js'

export const freeKey = 'linija:board'
/** Slobodna ploča: početna pozicija, svi odigrani potezi i koliko ih je trenutno na ploči. */
export type Free = { fen: string; path: string[]; at: number }
/** Slaganje pozicije: `brush` je figura koja se stavlja (npr. `wq`), `x` briše, prazno pomiče. */
export type Setup = { fen: string; brush: string }

export const newFree = (fen = DEFAULT_POSITION): Free => ({ fen, path: [], at: 0 })
export const emptyFen = '8/8/8/8/8/8/8/8 w - - 0 1'

export function readFree(storage: Pick<Storage, 'getItem'>): Free {
  try {
    const { fen, path, at } = JSON.parse(storage.getItem(freeKey) ?? '')
    if (problem(fen)) return newFree()
    const game = new Chess(fen)
    for (const san of path) game.move(san)
    return { fen, path, at: Number.isInteger(at) && at >= 0 && at <= path.length ? at : path.length }
  } catch { return newFree() }
}

const loose = (fen: string) => new Chess(fen, { skipValidation: true })

/** Rokada se izvodi iz položaja: dopuštena je kad su kralj i top na početnim poljima. */
function settle(game: Chess, turn = game.turn()) {
  const at = (square: string, piece: string) => { const p = game.get(square as Square); return p ? p.color + p.type === piece : false }
  const castling = [['e1', 'wk', 'h1', 'wr', 'K'], ['e1', 'wk', 'a1', 'wr', 'Q'], ['e8', 'bk', 'h8', 'br', 'k'], ['e8', 'bk', 'a8', 'br', 'q']]
    .map(([king, k, rook, r, letter]) => (at(king, k) && at(rook, r) ? letter : '')).join('')
  return `${game.fen().split(' ')[0]} ${turn} ${castling || '-'} - 0 1`
}

export const withTurn = (fen: string, turn: Color) => settle(loose(fen), turn)

export function erase(fen: string, square: Square) {
  const game = loose(fen)
  game.remove(square)
  return settle(game)
}

/** Stavlja figuru; drugi kralj iste boje zamjenjuje prvoga. */
export function place(fen: string, square: Square, piece: string) {
  const game = loose(fen)
  const [color, type] = piece as unknown as [Color, PieceSymbol]
  if (type === 'k') for (const old of game.findPiece({ type, color })) game.remove(old)
  game.remove(square)
  game.put({ type, color }, square)
  return settle(game)
}

export function shift(fen: string, from: Square, to: Square) {
  const piece = loose(fen).get(from)
  return piece && from !== to ? place(erase(fen, from), to, piece.color + piece.type) : fen
}

/** Zašto se iz pozicije ne može igrati; prazno ako može. */
export function problem(fen: string): string {
  const board = fen.split(' ')[0]
  if (!board.includes('K') || !board.includes('k')) return 'Both sides need a king.'
  if (/p/i.test(board.split('/')[0] + board.split('/')[7])) return 'Pawns cannot stand on the first or last rank.'
  if (board.replace(/[^A-Z]/g, '').length > 16 || board.replace(/[^a-z]/g, '').length > 16) return 'A side can have at most 16 pieces.'
  if (!validateFen(fen).ok) return 'This position is not valid.'
  const game = new Chess(fen)
  const other = game.turn() === 'w' ? 'b' : 'w'
  if (game.isAttacked(game.findPiece({ type: 'k', color: other })[0], game.turn())) return `${other === 'w' ? 'White' : 'Black'} is in check, so it must be ${other === 'w' ? 'White' : 'Black'} to move.`
  return ''
}
