import { analyse } from './engine.ts'
import { fetchStats, games, statsKey, type Filter, type Stats } from './explorer.ts'
import { pickReply } from './train.ts'
import { Chess } from 'chess.js'

export const bots = [800, 1200, 1600, 2000, 2400, 3000]
export const botKey = 'linija:bot'
export const readBot = (storage: Pick<Storage, 'getItem'>) => { const saved = Number(storage.getItem(botKey)); return bots.includes(saved) ? saved : 1200 }

/** S Lichess računom bot otvaranje igra kao ljudi te jačine. */
const players: Record<number, string[]> = { 800: ['0'], 1200: ['1200'], 1600: ['1600'], 2000: ['2000'], 2400: ['2200', '2500'] }
/** Ispod 1320 Stockfish nema svoju ljestvicu, pa slabiji bot među boljim potezima bira s više slučaja. */
export function weakness(rating: number) {
  if (rating >= 1320) return undefined
  const t = (rating - 800) / 400
  return { depth: t < 1 ? 4 : 5, lines: Math.round(24 - 4 * t), heat: 260 - 80 * t, random: 0.18 - 0.08 * t }
}

const cache = new Map<string, Stats>()

async function fromGames(fen: string, filter: Filter, token: string) {
  const key = statsKey(filter, fen)
  const stats = cache.get(key) ?? await fetchStats(fen, filter, token)
  cache.set(key, stats)
  if (games(stats) < 20) return null
  // Potez se bira onoliko često koliko se doista igra.
  return pickReply(Object.fromEntries(stats.moves.map((m) => [m.san, {}])), (s) => games(stats.moves.find((m) => m.san === s)!) - 1) ?? null
}

/** Bolji potezi su vjerojatniji; `heat` u centipješacima određuje koliko. */
export function pickWeak(lines: { cp: number; pv: string[] }[], heat: number, random: number): string {
  const clamp = (cp: number) => Math.max(-1500, Math.min(1500, cp))
  const weights = lines.map((l) => Math.exp((clamp(l.cp) - clamp(lines[0].cp)) / heat))
  let left = random * weights.reduce((a, b) => a + b, 0)
  return (lines.find((_, i) => (left -= weights[i]) < 0) ?? lines[0]).pv[0]
}

export async function botMove(fen: string, rating: number, token: string): Promise<string> {
  const game = new Chess(fen)
  // Trener igra i između ovih jačina, pa se uzima najbliža.
  const near = Object.keys(players).map(Number).reduce((a, b) => (Math.abs(b - rating) < Math.abs(a - rating) ? b : a))
  if (token && Math.abs(near - rating) <= 400 && game.moveNumber() <= 10) {
    const san = await fromGames(fen, { ratings: players[near], speeds: ['blitz', 'rapid'] }, token).catch(() => null)
    if (san) return san
  }
  const soft = weakness(rating)
  if (soft && Math.random() < soft.random) { const all = game.moves(); return all[Math.floor(Math.random() * all.length)] }
  const best = soft
    ? pickWeak((await analyse(fen, soft.depth, soft.lines)).lines, soft.heat, Math.random())
    : (await analyse(fen, rating < 2000 ? 10 : rating < 3000 ? 13 : 17, 1, 20, undefined, rating < 3000 ? rating : undefined)).best
  return game.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san
}
