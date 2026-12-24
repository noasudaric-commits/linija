import { analyseCoverage } from './coverage.ts'
import { games, type Stats } from './explorer.ts'
import { addLines } from './train.ts'
import type { Variations } from './variations.ts'

export type Step = { path: string[]; reply: string; answer: string; reach: number }
type Options = {
  variations: Variations; side: 'w' | 'b'; goal: number; max: number; maxPly?: number
  known: (path: string[]) => Stats | undefined
  load: (path: string[]) => Promise<unknown>
  choose: (path: string[]) => Promise<string | undefined>
  progress: (found: Step[]) => void; stopped: () => boolean
}

/** Puni najčešće rupe dok cilj nije ispunjen. Vraća samo prijedlog; ulazno stablo ostaje kakvo jest. */
export async function autofill({ variations, side, goal, max, maxPly = 30, known, load, choose, progress, stopped }: Options) {
  let tree = variations
  const steps: Step[] = []
  const skipped = new Set<string>()
  while (!stopped() && steps.length < max) {
    const { gaps, missing } = analyseCoverage(tree, side, known, goal, true)
    // Prvo sva potrebna statistika, da redoslijed rupa bude točan.
    const need = missing.find((path) => !skipped.has(path.join(' ')))
    if (need) {
      await load(need)
      if (!known(need)) skipped.add(need.join(' '))
      continue
    }
    const gap = gaps.find((g) => g.path.length + 1 < maxPly && !skipped.has([...g.path, g.reply].join(' ')))
    if (!gap) return { steps, variations: tree, complete: gaps.length === 0 && missing.length === 0 }
    const at = [...gap.path, gap.reply]
    const answer = await choose(at)
    if (!answer) { skipped.add(at.join(' ')); continue }
    tree = addLines(tree, [[...at, answer].join(' ')])
    steps.push({ ...gap, answer })
    progress([...steps])
  }
  return { steps, variations: tree, complete: false }
}

/** Koliko se često do pozicije dolazi ako ti igraš svoj repertoar; bez statistike se ne zna. */
export function reachOf(path: string[], side: 'w' | 'b', known: (path: string[]) => Stats | undefined): number | undefined {
  let reach = 1
  for (let i = 0; i < path.length; i++) {
    if ((i % 2 === 0) === (side === 'w')) continue
    const stats = known(path.slice(0, i))
    const move = stats?.moves.find((m) => m.san === path[i])
    if (!stats || !games(stats)) return undefined
    reach *= move ? games(move) / games(stats) : 0
  }
  return reach
}

/** Procjena broja tvojih novih poteza do cilja: pretpostavlja da se protivnikovi izbori i dublje granaju kao sada. */
export function estimateMoves(stats: Stats, reach: number, goal: number, depth = 6): number {
  if (!games(stats) || !depth) return 0
  const shares = stats.moves.map((m) => games(m) / games(stats))
  const count = (r: number, left: number): number => (left ? shares.reduce((sum, share) => (r * share >= 1 / goal ? sum + 1 + count(r * share, left - 1) : sum), 0) : 0)
  // Dublje se izbori sužavaju, pa sirova procjena podbacuje: četiri složena repertoara imala su 21 do 39 poteza umjesto 16 do 21.
  return Math.round(count(reach, depth) * 1.6)
}
