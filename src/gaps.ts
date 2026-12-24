import type { Variations } from './variations.ts'

export type Position = { path: string[]; covered: string[]; open: boolean }

/** Pozicije za provjeru: linije bez tvog odgovora i mjesta gdje protivnik bira potez. */
export function positions(root: Variations, side: 'w' | 'b'): Position[] {
  const found: Position[] = []
  const walk = (node: Variations, path: string[]) => {
    const mine = (path.length % 2 === 0) === (side === 'w')
    const covered = Object.keys(node)
    if (!mine && covered.length) found.push({ path, covered, open: false })
    if (mine && !covered.length && path.length) found.push({ path, covered, open: true })
    for (const san of covered) walk(node[san], [...path, san])
  }
  walk(root, [])
  return found.sort((a, b) => a.path.length - b.path.length)
}
