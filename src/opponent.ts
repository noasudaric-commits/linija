import { analyse } from './engine'
import { fetchStats, games, statsKey, type Filter, type Stats } from './explorer.ts'
import { pickReply } from './train.ts'
import { Chess } from 'chess.js'

/** Jačina računala kad za poziciju nema dovoljno partija. */
export const levels: [string, string, Filter | null, number][] = [
  ['masters', 'Kao majstori', null, 20],
  ['0', 'Kao igrači do 1199', { ratings: ['0', '1000'], speeds: ['blitz', 'rapid'] }, 1],
  ['1200', 'Kao igrači 1200 do 1599', { ratings: ['1200', '1400'], speeds: ['blitz', 'rapid'] }, 4],
  ['1600', 'Kao igrači 1600 do 1999', { ratings: ['1600', '1800'], speeds: ['blitz', 'rapid'] }, 9],
  ['2000', 'Kao igrači 2000 i više', { ratings: ['2000', '2200', '2500'], speeds: ['blitz', 'rapid'] }, 15],
]

const cache = new Map<string, Stats>()

async function fromGames(fen: string, filter: Filter | null, token: string) {
  const key = statsKey(filter, fen)
  const stats = cache.get(key) ?? await fetchStats(fen, filter, token)
  cache.set(key, stats)
  if (games(stats) < 20) return null
  // Potez se bira onoliko često koliko se doista igra.
  const total = games(stats)
  const san = pickReply(Object.fromEntries(stats.moves.map((m) => [m.san, {}])), (s) => games(stats.moves.find((m) => m.san === s)!) - 1)
  return san ? { san, note: `Odgovor iz partija: ${san} igra ${Math.max(1, Math.round((100 * games(stats.moves.find((m) => m.san === san)!)) / total))}% igrača.` } : null
}

export async function opponentMove(fen: string, level: string, skill: number, token: string): Promise<{ san: string; note: string }> {
  const chosen = levels.find(([id]) => id === level)
  if (chosen) {
    const found = await fromGames(fen, chosen[2], token).catch(() => null)
    if (found) return found
  }
  const { best } = await analyse(fen, 10, 1, chosen ? chosen[3] : skill)
  const { san } = new Chess(fen).move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] })
  return { san, note: chosen ? 'Za ovu poziciju nema dovoljno partija, pa igra Stockfish.' : '' }
}
