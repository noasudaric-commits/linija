import type { Puzzle } from './backup.ts'
import type { Kind } from './classify.ts'
import { kindNames, type GameStat } from './insights.ts'
import { isMe, type Me } from './me.ts'

export const lastKey = 'linija:last-lesson'

const when = (g: GameStat) => `${g.day} ${g.time ?? ''}`

/** Najnovija vlastita analizirana partija i njezina najskuplja pogreška; riješena se ne vraća. */
export function lastLesson(stats: GameStat[], me: Me[], puzzles: Puzzle[], done: string | null): { game: GameStat; puzzle: Puzzle | null } | null {
  const game = stats.filter((g) => isMe(me, g.user)).reduce<GameStat | null>((last, g) => (!last || when(g) > when(last) ? g : last), null)
  if (!game || game.id === done) return null
  const puzzle = puzzles.filter((p) => p.game === game.id).reduce<Puzzle | null>((worst, p) => (!worst || (p.loss ?? 0) > (worst.loss ?? 0) ? p : worst), null)
  return { game, puzzle }
}

/** Pogreška iz zadnje partije koja se pojavila u barem tri od zadnjih deset vlastitih partija. */
export function repeated(stats: GameStat[], me: Me[], game: GameStat): { kind: Kind; n: number; of: number } | null {
  const recent = stats.filter((g) => isMe(me, g.user)).sort((a, b) => when(b).localeCompare(when(a))).slice(0, 10)
  const found = (Object.keys(game.kinds) as Kind[]).filter((kind) => kindNames[kind] && kindNames[kind][1] !== 'own')
    .map((kind) => ({ kind, n: recent.filter((g) => g.kinds[kind]).length, of: recent.length })).filter((k) => k.n >= 3)
  return found.sort((a, b) => b.n - a.n)[0] ?? null
}
