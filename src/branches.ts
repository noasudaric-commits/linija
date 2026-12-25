import { Chess } from 'chess.js'
import { epd } from './explorer.ts'
import { openings } from './openings.ts'
import type { Repertoire } from './repertoireStorage.ts'
import { continuations, removeMove, type Variations } from './variations.ts'

/** Linija je put do kraja jedne grane stabla, pa nova nastaje čim se odigra drukčiji potez. `own` je naziv koji je korisnik dao. */
export type Branch = { path: string[]; name: string; own: boolean; /** Prvi potez koji nema nijedna druga linija. */ split: number }

const key = (path: string[]) => path.join(' ')
const inside = (path: string[], start: string[]) => start.every((san, i) => path[i] === san)

const names = new Map<string, string>()
/** Najdublji poznati naziv otvaranja na putu, s varijacijom. */
export function openingName(path: string[]): string {
  const known = names.get(key(path))
  if (known !== undefined) return known
  const game = new Chess()
  let name = ''
  for (const san of path) { game.move(san); name = openings[epd(game.fen())] ?? name }
  names.set(key(path), name)
  return name
}

export function branchesOf({ variations, chapters = [] }: Repertoire): Branch[] {
  const found: Branch[] = []
  const walk = (node: Variations, path: string[], split: number) => {
    const moves = Object.entries(node)
    if (!moves.length && path.length) {
      const own = chapters.filter((c) => inside(path, c.path)).sort((a, b) => b.path.length - a.path.length)[0]
      found.push({ path, name: own?.name ?? (openingName(path) || 'Unnamed line'), own: Boolean(own), split })
    }
    for (const [san, next] of moves) walk(next, [...path, san], moves.length > 1 ? path.length : split)
  }
  walk(variations, [], 0)
  return found
}

/** Naziv vrijedi za ovu liniju i kad se ona produži; prazan naziv vraća onaj iz otvaranja. */
export function renameBranch(repertoire: Repertoire, { path }: Branch, name: string): Repertoire {
  const { chapters = [] } = repertoire
  const covering = chapters.filter((c) => inside(path, c.path)).sort((a, b) => b.path.length - a.path.length)[0]
  const shared = covering && branchesOf(repertoire).filter((b) => inside(b.path, covering.path)).length > 1
  const rest = covering && !shared ? chapters.filter((c) => c !== covering) : chapters
  return { ...repertoire, chapters: name.trim() ? [...rest, { name: name.trim(), path }] : rest }
}

/** Briše samo poteze koje nema nijedna druga linija. */
export function removeBranch(repertoire: Repertoire, { path, split }: Branch): Repertoire {
  const cut = path.slice(0, split + 1)
  return {
    ...repertoire,
    variations: removeMove(repertoire.variations, cut),
    history: inside(repertoire.history, cut) ? cut.slice(0, -1) : repertoire.history,
    ...(repertoire.chapters ? { chapters: repertoire.chapters.filter((c) => !inside(c.path, cut)) } : {}),
  }
}

/** Potez protivnika kad se vježba samo jedna linija; izvan nje odlučuje cijeli repertoar. */
export const nextIn = (only: string[], path: string[], root: Variations) => {
  const san = inside(only, path) ? only[path.length] : undefined
  return san !== undefined && Object.hasOwn(continuations(root, path), san) ? san : undefined
}
