import { Chess } from 'chess.js'
import { epd, games, type Stats } from './explorer.ts'
import { openings } from './openings.ts'
import { isMate } from './score.ts'

export type Row = { san: string; name: string; mine: boolean; masters?: number; n?: number; share?: number; score?: number; result?: { white: number; draws: number; black: number }; cp?: number }
export type Sort = 'popular' | 'masters' | 'eval' | 'score'

/** Predloženi potezi: statistika, engine i ono što je već u repertoaru. Ocjena je iz perspektive strane na potezu, uspjeh iz perspektive `side`. */
export function candidates(fen: string, side: 'w' | 'b', covered: string[], stats: Stats | undefined, evals: Record<string, number>, sort: Sort, masters?: Stats): Row[] {
  const found = new Map((stats?.moves ?? []).map((m) => [m.san, m]))
  const elite = new Map((masters?.moves ?? []).map((m) => [m.san, games(m) / (games(masters!) || 1)]))
  const rows = [...new Set([...covered, ...found.keys(), ...elite.keys(), ...Object.keys(evals)])].map((san): Row => {
    const game = new Chess(fen)
    game.move(san)
    const m = found.get(san)
    const n = m && games(m)
    return {
      san, name: openings[epd(game.fen())] ?? '', mine: covered.includes(san), cp: evals[san], masters: elite.get(san),
      ...(m && n && stats ? { n, share: n / games(stats), score: ((side === 'w' ? m.white : m.black) + m.draws / 2) / n, result: { white: m.white, draws: m.draws, black: m.black } } : {}),
    }
  })
  // Uspjeh na šačici partija ne govori ništa, pa rijetki potezi idu na kraj.
  const value = (r: Row) => (sort === 'eval' ? r.cp : sort === 'masters' ? r.masters : sort === 'score' ? ((r.share ?? 0) >= 0.01 ? r.score : undefined) : stats ? r.share : r.masters) ?? -Infinity
  const order = (a: Row, b: Row) => (value(a) === value(b) ? 0 : value(b) > value(a) ? 1 : -1)
  return rows.sort((a, b) => order(a, b) || (b.cp ?? -Infinity) - (a.cp ?? -Infinity) || 0)
}

/** Prijedlog: najigraniji potez među onima koji po Stockfishu gube najviše 0,3 pješaka prema najboljem. */
export function suggest(rows: Row[]): Row | undefined {
  const rated = rows.filter((r) => r.cp !== undefined)
  const top = Math.max(...rated.map((r) => r.cp!))
  return rated.filter((r) => r.cp! >= top - 30).sort((a, b) => (b.share ?? b.masters ?? 0) - (a.share ?? a.masters ?? 0) || b.cp! - a.cp!)[0]
}

export const objects = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }
const worth = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

/** Što potez radi na ploči; samo ono što se može provjeriti iz pozicije. */
export function idea(fen: string, san: string): string {
  const game = new Chess(fen)
  const move = game.move(san)
  if (game.isCheckmate()) return 'gives checkmate'
  const found: string[] = []
  if (move.isKingsideCastle() || move.isQueensideCastle()) found.push('castles the king to safety')
  if (move.captured) found.push(`captures a ${objects[move.captured]}`)
  if (move.promotion) found.push('promotes a pawn')
  if (game.inCheck()) found.push('gives check')
  if (move.piece === 'p' && ['d4', 'e4', 'd5', 'e5'].includes(move.to)) found.push('takes the centre')
  const home = move.color === 'w' ? '1' : '8'
  // Razvoj je samo potez s početnog polja, i to na početku partije.
  if ({ n: 'bg', b: 'cf' }[move.piece as 'n']?.includes(move.from[0]) && move.from[1] === home && move.to[1] !== home && game.moveNumber() <= 20) found.push(`develops the ${objects[move.piece]}`)
  const enemy = move.color === 'w' ? 'b' : 'w'
  // Napad vrijedi spomenuti samo ako je figura nebranjena ili vrjednija od napadača.
  const target = game.board().flat().filter((p) => p && p.color === enemy && p.type !== 'k' && game.attackers(p.square, move.color).includes(move.to) &&
    (worth[p.type] > worth[game.get(move.to)!.type] || !game.attackers(p.square, enemy).length)).sort((a, b) => worth[b!.type] - worth[a!.type])[0]
  if (target) found.push(`attacks the ${objects[target.type]} on ${target.square}`)
  return found.slice(0, 2).join(' and ')
}

/** Rečenica uz protivnikov potez. Kad nema ničega konkretnijeg, gleda što pješak brani i otvara. */
export function explain(fen: string, san: string): string {
  const before = new Chess(fen)
  const game = new Chess(fen)
  const move = game.move(san)
  let text = idea(fen, san)
  if (!text) {
    const own = game.board().flat().filter((p) => p !== null && p.color === move.color)
    const enemy = move.color === 'w' ? 'b' : 'w'
    const found: string[] = []
    const guarded = own.find((p) => p!.type !== 'k' && p!.square !== move.to && before.attackers(p!.square, enemy).length > 0 && !before.attackers(p!.square, move.color).length && game.attackers(p!.square, move.color).includes(move.to))
    if (guarded) found.push(`defends the ${objects[guarded.type]} on ${guarded.square}`)
    if (move.piece === 'p') {
      const hit = (s: string) => game.attackers(s as typeof move.to, move.color).includes(move.to)
      const centre = ['d4', 'e4', 'd5', 'e5'].filter(hit)
      const held = centre.find((s) => game.get(s as typeof move.to)?.color === move.color)
      const [file, rank] = [move.to[0], move.color === 'w' ? '2' : '7']
      const bishop = own.find((p) => p!.type === 'b' && 'bg'.includes(file) && p!.square === (file === 'b' ? 'c' : 'f') + (move.color === 'w' ? '1' : '8'))
      if (held && held === guarded?.square) { /* obrana je već spomenuta */ } else if (held) found.push(`supports the pawn on ${held}`)
      else if (centre.length) found.push(`controls ${centre.join(' and ')}`)
      if (bishop && move.from[1] === rank) found.push(`makes room for the bishop on ${file}${rank}`)
      if (!found.length) {
        const side = [-1, 1].map((d) => String.fromCharCode(file.charCodeAt(0) + d) + (Number(move.to[1]) + (move.color === 'w' ? 1 : -1))).filter((s) => /^[a-h][1-8]$/.test(s) && hit(s))
        if (side.length) found.push(`takes ${side.join(' and ')} away from your pieces`)
      }
    }
    text = found.slice(0, 2).join(' and ')
  }
  return text && `${text[0].toUpperCase()}${text.slice(1)}.`
}

/** Koliko često potez stvarno dočekaš: „1 in 15 games”. */
export function expected(chance: number): string {
  const n = Math.round(1 / chance)
  return !(chance > 0) ? '' : n <= 1 ? 'most games' : n > 999 ? 'very rare' : `1 in ${n} games`
}

export function reason(fen: string, row: Row, rows: Row[]): string {
  const top = Math.max(...rows.map((r) => r.cp ?? -Infinity))
  const parts = [
    idea(fen, row.san),
    row.cp === undefined ? '' : row.cp >= top - (isMate(top) ? 0 : 5) ? 'it is Stockfish’s top choice' : isMate(row.cp) ? row.cp > 0 ? 'it also forces mate, but more slowly' : 'it allows a forced mate' : isMate(top) ? 'it misses a forced mate' : `it is ${((top - row.cp) / 100).toFixed(1)} behind Stockfish’s top choice`,
    row.share ? `it is played in ${Math.round(row.share * 100)}% of games` : '',
    row.score !== undefined && (row.n ?? 0) >= 100 ? `it scores ${Math.round(row.score * 100)}%` : '',
  ].filter(Boolean)
  return parts.length ? `Why ${row.san}: ${parts.join(', ').replace(/, ([^,]*)$/, ' and $1')}.` : ''
}
