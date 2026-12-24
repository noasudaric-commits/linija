import type { Puzzle } from './backup.ts'
import { croatian, plural } from './croatian.ts'
import { insights, kindNames, type GameStat } from './insights.ts'
import { openingAngle } from './puzzles.ts'

export type Retry = { puzzle: Puzzle; step: number; due: number }
export type Retries = Record<string, Retry>
export const retryKey = 'linija:retry'
export const seenKey = 'linija:seen'

const days = [1, 3, 7, 16]
const day = 86_400_000

/** Promašen zadatak vraća se sutra, pa sve rjeđe; nakon četiri uspjeha smatra se naučenim. */
export function schedule(list: Retries, puzzle: Puzzle, solved: boolean, now: number): Retries {
  const { [puzzle.fen]: old, ...rest } = list
  if (!solved) return { ...rest, [puzzle.fen]: { puzzle, step: 0, due: now + day } }
  if (!old || old.step + 1 >= days.length) return rest
  // Rješavanje prije roka ne pomiče raspored.
  return { ...rest, [puzzle.fen]: old.due > now ? old : { ...old, step: old.step + 1, due: now + days[old.step + 1] * day } }
}

export type Sources = { own: Puzzle[]; openings: { angle: string; why: string }[]; themes: { angle: string; why: string }[] }

/** Otvaranja prema tome koliko ih igraš, a teme prema tome koliko često u njima griješiš. */
export function personalSources(own: Puzzle[], stats: GameStat[], repertoire: string[]): Sources {
  const found = insights(stats)
  const played = new Map<string, number>()
  for (const o of found.openings) played.set(o.name, (played.get(o.name) ?? 0) + o.n)
  const names = [...new Set([...[...played].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name]) => name), ...repertoire])].slice(0, 8)
  return {
    own,
    openings: names.map((name) => ({ angle: openingAngle(name), why: `${croatian(name)}: ${played.has(name) ? `igraš je u ${plural(played.get(name)!, 'analiziranoj partiji', 'analizirane partije', 'analiziranih partija')}` : 'imaš je u repertoaru'}.` })),
    themes: found.kinds.filter((k) => kindNames[k.kind][1] !== 'own').slice(0, 3).map((k) => ({ angle: kindNames[k.kind][1], why: `${kindNames[k.kind][0]}: u tvojim partijama ${plural(k.n, 'put', 'puta', 'puta')}.` })),
  }
}

/** Sljedeći zadatak: prvo dospjeli promašaji, zatim naizmjence tvoja pogreška, otvaranje i slaba tema. */
export async function nextPersonal(sources: Sources, retries: Retries, seen: string[], turn: number, load: (angle: string) => Promise<Puzzle | undefined>, now: number): Promise<Puzzle | null> {
  const due = Object.values(retries).filter((r) => r.due <= now && r.puzzle.fen !== seen[0]).sort((a, b) => a.due - b.due)[0]
  if (due) return { ...due.puzzle, why: 'Ovaj si zadatak promašio, pa se vraća na ponavljanje.' }
  const waiting = new Set(Object.keys(retries))
  const mine = sources.own.filter((p) => !waiting.has(p.fen))
  // Neviđene pogreške dolaze prve, a zatim one koje dugo nisi vidio.
  const own = mine.find((p) => !seen.includes(p.fen)) ?? [...mine].sort((a, b) => seen.indexOf(b.fen) - seen.indexOf(a.fen))[0]
  let problem: unknown
  const from = async (list: { angle: string; why: string }[]) => {
    const source = list[Math.floor(turn / 3) % (list.length || 1)]
    if (!source) return null
    try { const found = await load(source.angle); return found ? { ...found, why: source.why } : null } catch (error) { problem = error; return null }
  }
  const order = [
    async () => (own ? { ...own, why: `Iz tvoje partije: odigrao si ${own.played}, a postoji bolji potez.` } : null),
    () => from(sources.openings),
    () => from(sources.themes),
  ]
  for (let i = 0; i < 3; i++) {
    const found = await order[(turn + i) % 3]()
    if (found) return found
  }
  if (problem) throw problem
  return null
}

export function readRetries(storage: Pick<Storage, 'getItem'>, valid: (p: Partial<Puzzle> | null) => boolean): Retries {
  try {
    const saved: unknown = JSON.parse(storage.getItem(retryKey) ?? '{}')
    if (typeof saved !== 'object' || !saved || Array.isArray(saved)) return {}
    return Object.fromEntries(Object.entries(saved).filter(([, r]) => valid(r?.puzzle) && Number.isInteger(r.step) && Number.isFinite(r.due)))
  } catch { return {} }
}
