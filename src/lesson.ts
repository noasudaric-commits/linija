import type { Puzzle } from './backup.ts'

export type Lesson = { day: string; puzzles: Puzzle[]; done: number }
export const lessonKey = 'linija:lesson'
export const lessonSize = 10

/** Današnja lekcija; jučerašnja više ne vrijedi. */
export function readLesson(storage: Pick<Storage, 'getItem'>, today: Date): Lesson | null {
  try {
    const saved = JSON.parse(storage.getItem(lessonKey) ?? 'null')
    return saved?.day === today.toDateString() && Array.isArray(saved.puzzles) && saved.puzzles.length > 0 && Number.isInteger(saved.done) ? saved : null
  } catch { return null }
}

/** Najprije vlastite pogreške, ostatak iz tema u kojima griješiš ili tvojih otvaranja. Izvor koji ne odgovori se preskače. */
export async function buildLesson(own: Puzzle[], angles: string[], load: (angle: string) => Promise<Puzzle[]>, today: Date, random = Math.random): Promise<Lesson> {
  const mix = <T,>(list: T[]) => list.map((item) => ({ item, at: random() })).sort((a, b) => a.at - b.at).map(({ item }) => item)
  const puzzles = mix(own).slice(0, lessonSize)
  let problem: unknown
  for (const angle of [...mix(angles).slice(0, 2), 'mix']) {
    const missing = lessonSize - puzzles.length
    if (missing <= 0) break
    try {
      const found = (await load(angle)).filter((p) => !puzzles.some((q) => q.fen === p.fen))
      puzzles.push(...found.slice(0, angle === 'mix' ? missing : Math.ceil(missing / 2)))
    } catch (error) { problem = error }
  }
  if (!puzzles.length) throw problem ?? new Error('There are no puzzles for the lesson.')
  return { day: today.toDateString(), puzzles, done: 0 }
}
