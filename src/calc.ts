import { Chess } from 'chess.js'

export type Look = (fen: string) => Promise<{ cp: number; best: string }>
export type Verdict = 'better' | 'equal' | 'worse'
export type Review = {
  best: string; bestCp: number; candidates: { san: string; cp: number }[]
  /** Prvo mjesto na kojem je protivnik imao bolji odgovor od onoga koji si računao. */
  missed?: { ply: number; expected: string; assumed: string; cost: number }
  /** Protivnikov najbolji odgovor na kraju linije, ako je on na potezu. */
  next?: string
  endCp: number; verdict: Verdict
}
export type Calc = { fen: string; step: 'pick' | 'line' | 'judge' | 'review'; candidates: string[]; line: string[]; shown: number; guess?: Verdict; review?: Review }

export const verdictOf = (cp: number): Verdict => (cp >= 100 ? 'better' : cp <= -100 ? 'worse' : 'equal')

export function after(fen: string, line: string[]): Chess {
  const game = new Chess(fen)
  for (const san of line) game.move(san)
  return game
}

const sanOf = (fen: string, uci: string) => new Chess(fen).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san

export async function reviewCalc(fen: string, candidates: string[], line: string[], look: Look): Promise<Review> {
  // Ocjena je uvijek iz perspektive strane na potezu.
  const at = async (moves: string[]) => {
    const game = after(fen, moves)
    return { fen: game.fen(), ...(game.isGameOver() ? { cp: game.isCheckmate() ? -10000 : 0, best: '' } : await look(game.fen())) }
  }
  const start = await at([])
  const scored: Review['candidates'] = []
  for (const san of candidates) scored.push({ san, cp: -(await at([san])).cp })
  let missed: Review['missed']
  for (let ply = 1; ply < line.length && !missed; ply += 2) {
    const before = await at(line.slice(0, ply))
    const cost = before.cp + (await at(line.slice(0, ply + 1))).cp
    if (before.best && cost >= 80) missed = { ply, expected: sanOf(before.fen, before.best), assumed: line[ply], cost }
  }
  const end = await at(line)
  const endCp = line.length % 2 ? -end.cp : end.cp
  return { best: sanOf(fen, start.best), bestCp: start.cp, candidates: scored, missed, next: line.length % 2 && end.best ? sanOf(end.fen, end.best) : undefined, endCp, verdict: verdictOf(endCp) }
}
