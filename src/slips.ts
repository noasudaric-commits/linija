import { Chess } from 'chess.js'
import { analyse } from './engine.ts'
import { byLoss, expected } from './gamereview.ts'
import { continuations, type Variations } from './variations.ts'

/** Protivnikov potez izvan repertoara koji treba kazniti. `path` je linija prije njega. */
export type Slip = { path: string[]; san: string; label: 'inaccuracy' | 'mistake'; before: string; fen: string; uci: string; best: string; bestSan: string; cp: number }

/** Potezi koji po granicama iz pregleda partije gube 0,05 do 0,20 očekivanih bodova, a nisu u repertoaru. */
export function slipsIn(lines: { san: string; cp: number }[], known: string[]) {
  const top = expected(lines[0]?.cp ?? 0)
  return lines.filter((l) => !known.includes(l.san) && top - expected(l.cp) >= 0.05 && top - expected(l.cp) < 0.2)
}

/** Preočito: mat ili uzimanje figure koja je ostavljena bez obrane. */
export function obvious(fen: string, uci: string): boolean {
  const game = new Chess(fen)
  const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  if (game.isCheckmate()) return true
  return Boolean(move.captured && move.captured !== 'p' && !new Chess(move.after).moves({ verbose: true }).some((m) => m.to === move.to))
}

export async function findSlip(path: string[], known: string[], random = Math.random): Promise<Slip | null> {
  const game = new Chess()
  for (const san of path) game.move(san)
  if (game.isGameOver()) return null
  const before = game.fen()
  const { lines } = await analyse(before, 10, 16)
  const rated = lines.map((l) => ({ cp: l.cp, san: new Chess(before).move({ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), promotion: l.pv[0][4] }).san }))
  const options = slipsIn(rated, known).map((o) => ({ o, at: random() })).sort((a, b) => a.at - b.at).slice(0, 4)
  if (!options.length) return null
  const top = expected((await analyse(before, 13)).cp)
  for (const { o: { san } } of options) {
    const move = new Chess(before).move(san)
    if (new Chess(move.after).isGameOver()) continue
    // Plitka ocjena samo bira; dublja mora potvrditi da je potez doista pogreška.
    const { cp, best } = await analyse(move.after, 13)
    const label = byLoss(top - (1 - expected(cp)))
    if ((label !== 'inaccuracy' && label !== 'mistake') || obvious(move.after, best)) continue
    const bestSan = new Chess(move.after).move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] }).san
    return { path, san, label, before, fen: move.after, uci: move.from + move.to, best, bestSan, cp }
  }
  return null
}

/** Kaznio si ako si zadržao gotovo sve što je pogreška dala. */
export async function punishes(slip: Slip, san: string): Promise<boolean> {
  if (san === slip.bestSan) return true
  const game = new Chess(slip.fen)
  game.move(san)
  if (game.isGameOver()) return game.isCheckmate()
  return expected(slip.cp) - (1 - expected((await analyse(game.fen(), 13)).cp)) <= 0.03
}

/** Slučajna šetnja kroz repertoar, pa se češće pozicije češće i biraju. Vraća mjesto na kojem je protivnik na potezu. */
export function wander(root: Variations, side: 'w' | 'b', random = Math.random): string[] | null {
  let node = root
  const path: string[] = []
  const stops: string[][] = []
  for (;;) {
    if ((path.length % 2 === 0) !== (side === 'w') && path.length) stops.push([...path])
    const moves = Object.keys(node)
    if (!moves.length) break
    const san = moves[Math.floor(random() * moves.length)]
    path.push(san)
    node = node[san]
  }
  const deep = stops.filter((p) => p.length >= 3)
  const list = deep.length ? deep : stops
  return list[Math.floor(random() * list.length)] ?? null
}

export async function repertoireSlip(root: Variations, side: 'w' | 'b'): Promise<Slip | null> {
  for (let i = 0; i < 5; i++) {
    const path = wander(root, side)
    const slip = path && await findSlip(path, Object.keys(continuations(root, path)))
    if (slip) return slip
  }
  return null
}
