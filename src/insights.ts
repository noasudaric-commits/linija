import { Chess } from 'chess.js'
import { epd } from './explorer.ts'
import type { GameReport } from './games.ts'
import { openings } from './openings.ts'

export type Phase = 'opening' | 'middlegame' | 'endgame'
export type Kind = 'missedMate' | 'allowedMate' | 'hanging' | 'missedCapture' | 'other'
export type GameStat = {
  id: string; user: string; day: string; color: 'w' | 'b'; opening: string; score: number | null
  phases: Record<Phase, { n: number; loss: number }>; kinds: Partial<Record<Kind, number>>
}
export type Eval = { cp: number; best: string }

export const statsKey = 'linija:analysis'
export const phaseNames: Record<Phase, string> = { opening: 'Otvaranje', middlegame: 'Središnjica', endgame: 'Završnica' }
/** Naziv pogreške i tema zadataka kojom se vježba. */
export const kindNames: Record<Kind, [string, string]> = {
  hanging: ['Ostavljena figura', 'hangingPiece'], missedCapture: ['Propušteno uzimanje', 'hangingPiece'], missedMate: ['Propušten mat', 'mateIn2'],
  allowedMate: ['Dopušten mat', 'defensiveMove'], other: ['Ostale pogreške', 'own'],
}

const worth: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }
const clamp = (cp: number) => Math.max(-1000, Math.min(1000, cp))

/** Gubitak poteza. Razlika između +15 i +25 nije pogreška, pa se ocjene režu na 10 pješaka. */
export const lossAt = (evals: Eval[], i: number) => Math.max(0, clamp(evals[i].cp) + clamp(evals[i + 1].cp))

/** Završnica je kad ostane najviše šest figura bez pješaka i kraljeva; otvaranje je prvih deset poteza. */
export function phaseOf(fen: string, ply: number): Phase {
  return (fen.split(' ')[0].match(/[qrbn]/gi)?.length ?? 0) <= 6 ? 'endgame' : ply < 20 ? 'opening' : 'middlegame'
}

/** Potez koji osvaja figuru: uzima vrjedniju ili onu koju se ne može vratiti. */
function winsPiece(fen: string, uci: string): boolean {
  if (!uci) return false
  const game = new Chess(fen)
  const move = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  if (!move.captured || move.captured === 'p') return false
  return worth[move.captured] > worth[move.piece] || !game.moves({ verbose: true }).some((m) => m.to === move.to)
}

export function classify(before: string, after: string, mine: Eval, reply: Eval): Kind {
  if (mine.cp >= 10000) return 'missedMate'
  if (reply.cp >= 10000) return 'allowedMate'
  if (winsPiece(after, reply.best)) return 'hanging'
  if (winsPiece(before, mine.best)) return 'missedCapture'
  return 'other'
}

export function gameStat(report: GameReport, user: string, fens: string[], evals: Eval[]): GameStat {
  const stat: GameStat = {
    id: report.id, user, day: report.day, color: report.color, score: report.score,
    opening: fens.reduce((name, fen) => openings[epd(fen)] ?? name, '').split(':')[0],
    phases: { opening: { n: 0, loss: 0 }, middlegame: { n: 0, loss: 0 }, endgame: { n: 0, loss: 0 } }, kinds: {},
  }
  for (let i = report.color === 'w' ? 0 : 1; i < report.moves.length; i += 2) {
    const loss = lossAt(evals, i)
    const phase = stat.phases[phaseOf(fens[i], i)]
    phase.n++
    phase.loss += loss
    if (loss >= 150) {
      const kind = classify(fens[i], fens[i + 1], evals[i], evals[i + 1])
      stat.kinds[kind] = (stat.kinds[kind] ?? 0) + 1
    }
  }
  return stat
}

export function readStats(storage: Pick<Storage, 'getItem'>): GameStat[] {
  try {
    const saved = JSON.parse(storage.getItem(statsKey) ?? '[]')
    return Array.isArray(saved) ? saved.filter((s) => typeof s?.id === 'string' && typeof s.day === 'string' && s.phases?.endgame && s.kinds) : []
  } catch { return [] }
}

const all = (list: GameStat[], phase?: Phase) => list.flatMap((s) => (phase ? [s.phases[phase]] : Object.values(s.phases))).reduce((a, p) => ({ n: a.n + p.n, loss: a.loss + p.loss }), { n: 0, loss: 0 })
const average = ({ n, loss }: { n: number; loss: number }) => (n ? loss / n / 100 : 0)

export function insights(list: GameStat[]) {
  const phases = (Object.keys(phaseNames) as Phase[]).map((phase) => { const sum = all(list, phase); return { phase, n: sum.n, loss: average(sum), small: sum.n < 40 } })
  const kinds = (Object.keys(kindNames) as Kind[]).map((kind) => ({ kind, n: list.reduce((sum, s) => sum + (s.kinds[kind] ?? 0), 0) })).filter((k) => k.n).sort((a, b) => Number(a.kind === 'other') - Number(b.kind === 'other') || b.n - a.n)
  const groups = new Map<string, GameStat[]>()
  for (const s of list) if (s.opening) groups.set(`${s.color} ${s.opening}`, [...(groups.get(`${s.color} ${s.opening}`) ?? []), s])
  const openingRows = [...groups.values()].map((g) => {
    const scored = g.filter((s) => s.score !== null)
    return { name: g[0].opening, color: g[0].color, n: g.length, score: scored.length ? scored.reduce((sum, s) => sum + s.score!, 0) / scored.length : null, loss: average(all(g)), small: g.length < 5 }
  }).sort((a, b) => b.n - a.n)
  // Jednake skupine partija od starijih prema novijima; nepotpuna najstarija otpada.
  const size = list.length >= 40 ? 10 : 5
  const sorted = [...list].sort((a, b) => a.day.localeCompare(b.day))
  const trend = []
  for (let end = sorted.length; end >= size && trend.length < 6; end -= size) {
    const part = sorted.slice(end - size, end)
    trend.unshift({ from: part[0].day, to: part[size - 1].day, loss: average(all(part)) })
  }
  const worst = phases.filter((p) => !p.small).sort((a, b) => b.loss - a.loss)[0]
  return { phases, kinds, openings: openingRows, trend, size, worst }
}
