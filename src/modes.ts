export type Mode = 'classic' | 'games' | 'repertoire' | 'lesson'

export const modes: { id: Mode; label: string; small: string; icon: 'puzzle' | 'games' | 'book' | 'lesson' }[] = [
  { id: 'classic', label: 'Puzzles', small: 'At your level, by theme', icon: 'puzzle' },
  { id: 'games', label: 'From your games', small: 'Your own mistakes, played better', icon: 'games' },
  { id: 'repertoire', label: 'From your repertoire', small: 'Positions your openings lead to', icon: 'book' },
  { id: 'lesson', label: 'Daily lesson', small: 'Ten puzzles built from your mistakes', icon: 'lesson' },
]
export const modeName = (mode: Mode) => modes.find((m) => m.id === mode)!.label

/** Popisi unutar „From your games”; sve ostalo je tema ili otvaranje s Lichessa. */
export const isSource = (source: string) => source === 'me' || source === 'own'
