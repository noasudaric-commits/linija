import { Chess } from 'chess.js'
import { analyse } from './engine.ts'
import { epd } from './explorer.ts'
import { byLoss, expected } from './gamereview.ts'
import { openings } from './openings.ts'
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

const plain = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/**
 * Mjesta gdje je protivnik na potezu, a otvaranje repertoara već je na ploči; 2...f6 nakon 1.e4 e5 2.Nf3 još nije španjolska.
 * Repertoar nazvan po otvaranju daje samo to otvaranje, a svaki drugi sva otvaranja svojih linija.
 */
export function openingStops(root: Variations, side: 'w' | 'b', title: string): { openings: string[]; stops: string[][] } {
  const game = new Chess()
  // „French and Nimzo-Indian” nije jedno otvaranje, pa vrijede sva.
  const wanted = / and |[&+]/i.test(title) ? '' : plain(title)
  const named = new Set<string>()
  const found: { path: string[]; family: string; below: Set<string> }[] = []
  const walk = (node: Variations, path: string[], name: string): Set<string> => {
    const family = name.split(':')[0]
    if (family && wanted.length > 3 && (plain(name).includes(wanted) || wanted.includes(plain(family)))) named.add(family)
    const below = new Set<string>()
    for (const [san, next] of Object.entries(node)) {
      game.move(san)
      for (const f of walk(next, [...path, san], openings[epd(game.fen())] ?? name)) below.add(f)
      game.undo()
    }
    if (!below.size && family) below.add(family)
    if (family && path.length > 1 && (path.length % 2 === 0) !== (side === 'w')) found.push({ path, family, below })
    return below
  }
  const all = walk(root, [], '')
  const chosen = named.size ? named : all
  return { openings: [...chosen], stops: found.filter(({ family, below }) => [...below].some((f) => chosen.has(f) && f.startsWith(family))).map((f) => f.path) }
}

export async function repertoireSlip(root: Variations, side: 'w' | 'b', title: string): Promise<Slip | null> {
  const stops = openingStops(root, side, title).stops.map((path) => ({ path, at: Math.random() })).sort((a, b) => a.at - b.at)
  for (const { path } of stops.slice(0, 5)) {
    const slip = await findSlip(path, Object.keys(continuations(root, path)))
    if (slip) return slip
  }
  return null
}
