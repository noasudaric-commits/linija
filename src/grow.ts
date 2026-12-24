import { positions } from './gaps.ts'
import { games, type Stats } from './explorer.ts'
import type { Variations } from './variations.ts'

export type Candidate = { path: string[]; reply: string; share: number }

/** Česti protivnikovi potezi na koje repertoar nema odgovor, najčešći prvi. */
export function missingReplies(root: Variations, side: 'w' | 'b', statsFor: (path: string[]) => Stats | undefined, minShare = 0.1): Candidate[] {
  const all = positions(root, side)
  const unanswered = new Set(all.filter((p) => p.open).map((p) => p.path.join(' ')))
  return all.filter((p) => !p.open).flatMap(({ path, covered }) => {
    const stats = statsFor(path)
    if (!stats) return []
    return stats.moves
      .map((m) => ({ path, reply: m.san, share: games(m) / games(stats) }))
      .filter((c) => c.share >= minShare && (!covered.includes(c.reply) || unanswered.has([...path, c.reply].join(' '))))
  }).sort((a, b) => b.share - a.share)
}
