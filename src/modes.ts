export type Mode = 'classic' | 'games' | 'repertoire' | 'lesson' | 'survival' | 'daily' | 'calc'

export const modes: { id: Mode; label: string; small: string; icon: 'puzzle' | 'games' | 'book' | 'lesson' | 'flame' | 'day' | 'calc' }[] = [
  { id: 'classic', label: 'Puzzles', small: 'At your level, by theme', icon: 'puzzle' },
  { id: 'games', label: 'From your games', small: 'Your own mistakes, played better', icon: 'games' },
  { id: 'repertoire', label: 'From your repertoire', small: 'Positions your openings lead to', icon: 'book' },
  { id: 'lesson', label: 'Daily lesson', small: 'Ten puzzles picked for you', icon: 'lesson' },
  { id: 'calc', label: 'Full calculation', small: 'The whole line in your head', icon: 'calc' },
  { id: 'survival', label: 'Survival', small: 'Harder and harder, three misses', icon: 'flame' },
  { id: 'daily', label: 'Daily puzzle', small: 'One a day, the same for everyone', icon: 'day' },
]
export const modeName = (mode: Mode) => modes.find((m) => m.id === mode)!.label

/** Popisi unutar „From your games”; sve ostalo je tema ili otvaranje s Lichessa. */
export const isSource = (source: string) => source === 'me' || source === 'own'

export const lives = 3
export type Run = { solved: number; missed: number }
export const bestKey = 'linija:survival'
/** Svakih pet riješenih zadaci su teži; brojevi odgovaraju Lichessovim razinama težine. */
export const survivalRating = (solved: number) => [900, 1200, 1500, 1800, 2100][Math.min(4, Math.floor(solved / 5))]
export const runOver = (run: Run) => run.missed >= lives
export function readBest(storage: Pick<Storage, 'getItem'>) {
  const best = Number(storage.getItem(bestKey))
  return Number.isInteger(best) && best > 0 ? best : 0
}
