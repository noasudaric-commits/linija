import { Chess } from 'chess.js'
import { openings } from './openings.ts'
import { epd } from './explorer.ts'

export type Score = { name: string; n: number; wins: number; draws: number }

/** Tvoj učinak iz PGN-a: ukupno, po boji i po otvaranju. */
export function summarize(pgn: string, user: string): Score[] {
  const scores = new Map<string, Score>()
  const openingScores = new Map<string, Score>()
  const add = (map: Map<string, Score>, name: string, win: boolean, draw: boolean) => {
    const s = map.get(name) ?? { name, n: 0, wins: 0, draws: 0 }
    map.set(name, { name, n: s.n + 1, wins: s.wins + Number(win), draws: s.draws + Number(draw) })
  }
  for (const text of pgn.split(/\n(?=\[Event )/)) {
    const game = new Chess()
    try { game.loadPgn(text) } catch { continue }
    const h = game.getHeaders()
    const me = user.trim().toLowerCase()
    const color = h.White?.toLowerCase() === me ? 'w' : h.Black?.toLowerCase() === me ? 'b' : null
    if (!color || !['1-0', '0-1', '1/2-1/2'].includes(h.Result ?? '')) continue
    const win = h.Result === (color === 'w' ? '1-0' : '0-1')
    const draw = h.Result === '1/2-1/2'
    const opening = game.history({ verbose: true }).reduce((name, m) => openings[epd(m.after)] ?? name, 'Nepoznato otvaranje')
    add(scores, 'Ukupno', win, draw)
    add(scores, color === 'w' ? 'Bijelima' : 'Crnima', win, draw)
    add(openingScores, `${opening.split(':')[0]} (${color === 'w' ? 'bijeli' : 'crni'})`, win, draw)
  }
  return [...scores.values(), ...[...openingScores.values()].sort((a, b) => b.n - a.n).slice(0, 8)]
}
