/** Uobičajene oznake uz potez i njihovi brojevi u PGN-u. */
export const marks = ['!!', '!', '!?', '?!', '?', '??'] as const
export type Mark = (typeof marks)[number]
export const markNames: Record<Mark, string> = { '!!': 'Brilliant', '!': 'Good', '!?': 'Interesting', '?!': 'Dubious', '?': 'Mistake', '??': 'Blunder' }
export const nags: Record<Mark, number> = { '!': 1, '?': 2, '!!': 3, '??': 4, '!?': 5, '?!': 6 }

export const isMark = (value: unknown): value is Mark => marks.includes(value as Mark)
export const markOfNag = (nag: string) => marks.find((m) => `$${nags[m]}` === nag)

/** Neispravne oznake se preskaču, da jedna loša ne sakrije cijeli repertoar. */
export function readMarks(value: unknown): Record<string, Mark> | undefined {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  return Object.fromEntries(Object.entries(value).filter((e): e is [string, Mark] => isMark(e[1])))
}
