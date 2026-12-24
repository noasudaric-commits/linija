import { Chess } from 'chess.js'
import { epd } from './explorer.ts'
import { openings } from './openings.ts'

export type Label = 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book' | 'inaccuracy' | 'mistake' | 'miss' | 'blunder'
/** Ocjena iz perspektive strane na potezu; `second` je druga najbolja mogućnost, ako postoji. */
export type Look = { cp: number; best: string; pv: string[]; second?: number }
export type Row = { san: string; label: Label; before: number; after: number; accuracy: number; best: string; white: number }

/** Znak, naziv i boja oznake. Znakovi su uobičajeni šahovski, boje su Linijine. */
export const labels: Record<Label, [string, string, string]> = {
  brilliant: ['!!', 'Briljantan', '#a06bff'], great: ['!', 'Sjajan', '#4f7cff'], best: ['★', 'Najbolji', '#1f8fe0'], excellent: ['▲', 'Odličan', '#4aa3c7'], good: ['●', 'Dobar', '#7f97a8'],
  book: ['≡', 'Knjiški', '#8d7bb0'], inaccuracy: ['?!', 'Nepreciznost', '#e0b13a'], mistake: ['?', 'Pogreška', '#e8893a'], miss: ['×', 'Propuštena prilika', '#e06a8a'], blunder: ['??', 'Gruba pogreška', '#d8453a'],
}

/** Očekivani bodovi od 0 do 1 po Lichessovoj formuli; mat je siguran ishod. */
export function expected(cp: number): number {
  if (Math.abs(cp) >= 10000) return cp > 0 ? 1 : 0
  return 0.5 + 0.5 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)
}

/** Točnost poteza u postocima po Lichessovoj formuli. */
export const accuracyOf = (before: number, after: number) => Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, before - after) * 100) - 3.1669))

export function byLoss(loss: number): Label {
  return loss <= 0 ? 'best' : loss <= 0.02 ? 'excellent' : loss < 0.05 ? 'good' : loss < 0.1 ? 'inaccuracy' : loss < 0.2 ? 'mistake' : 'blunder'
}

/** Broj početnih poteza koji prolaze kroz imenovana otvaranja; dopušta najviše dva neimenovana poteza između njih. */
export function bookPlies(fens: string[]): number {
  let last = 0
  for (let i = 1; i < fens.length && i - last <= 3; i++) if (openings[epd(fens[i])]) last = i
  return last
}

const worth: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }

/** Prava žrtva: nakon najboljeg odgovora i mojeg sljedećeg poteza i dalje mi nedostaje figura. */
function sacrifice(fen: string, uci: string, pv: string[]): boolean {
  const game = new Chess(fen)
  const me = game.turn()
  let balance = 0
  for (const [i, m] of [uci, ...pv.slice(0, 2)].entries()) {
    try {
      const move = game.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] })
      if (move.captured) balance += (move.color === me ? 1 : -1) * worth[move.captured]
      if (i === 1 && !move.captured) return false
    } catch { return false }
  }
  return balance <= -2
}

export function reviewRows(moves: string[], looks: Look[]): Row[] {
  const game = new Chess()
  const played = moves.map((san) => game.move(san))
  const fens = [new Chess().fen(), ...played.map((m) => m.after)]
  const book = bookPlies(fens)
  const rows: Row[] = []
  for (const [i, move] of played.entries()) {
    const now = looks[i]
    const uci = move.from + move.to + (move.promotion ?? '')
    const before = expected(now.cp)
    const isBest = uci === now.best
    // Isti potez i dublja analiza znaju dati sitnu razliku; najbolji potez po definiciji ne gubi ništa.
    const after = isBest ? before : Math.min(before, 1 - expected(looks[i + 1].cp))
    const loss = before - after
    const second = now.second === undefined ? undefined : expected(now.second)
    const only = new Chess(fens[i]).moves().length === 1
    const recapture = i > 0 && played[i - 1].captured !== undefined && played[i - 1].to === move.to
    const slip = i > 0 ? rows[i - 1].before - rows[i - 1].after : 0
    let label = byLoss(loss)
    if (i < book && loss < 0.1 && Math.abs(now.cp) < 10000) label = 'book'
    else if (!only && loss <= 0.02 && after >= 0.5 && (second ?? 1) < 0.9 && sacrifice(fens[i], uci, looks[i + 1].pv)) label = 'brilliant'
    else if (!only && isBest && !recapture && second !== undefined && before - second >= 0.15 && before >= 0.4) label = 'great'
    else if (loss >= 0.1 && slip >= 0.1 && before >= 0.75 && after >= 0.45) label = 'miss'
    rows.push({ san: move.san, label, before, after, accuracy: accuracyOf(before, after), best: now.best, white: move.color === 'w' ? after : 1 - after })
  }
  return rows
}

export function summary(rows: Row[], color: 'w' | 'b') {
  const mine = rows.filter((_, i) => (i % 2 === 0) === (color === 'w'))
  const counts: Partial<Record<Label, number>> = {}
  for (const { label } of mine) counts[label] = (counts[label] ?? 0) + 1
  return { accuracy: mine.length ? mine.reduce((sum, r) => sum + r.accuracy, 0) / mine.length : 0, counts }
}

export type Reviewed = { fens: string[]; looks: Look[]; rows: Row[] }
/** Gotovi pregledi ostaju dok je stranica otvorena. */
export const ready = new Map<string, Reviewed>()
export const reviewOf = (id: string) => ready.get(id)
