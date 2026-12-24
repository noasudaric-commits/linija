import { Chess } from 'chess.js'
import { openings } from './openings.ts'
import { epd } from './explorer.ts'
import type { Variations } from './variations.ts'

export type Opening = { name: string; lines: { path: string[]; text: string }[] }

export const moveText = (path: string[]) => path.map((san, i) => (i % 2 ? san : `${i / 2 + 1}.${san}`)).join(' ')

// Stablo se nikad ne mijenja na mjestu, pa isti objekt uvijek ima iste linije.
const known = new WeakMap<Variations, Opening[]>()

/** Sve linije do kraja, grupirane po nazivu otvaranja. */
export function openingLines(root: Variations): Opening[] {
  const ready = known.get(root)
  if (ready) return ready
  const groups = new Map<string, Opening>()
  const game = new Chess()
  const walk = (node: Variations, path: string[], name: string) => {
    const children = Object.entries(node)
    if (!children.length && path.length) {
      const group = groups.get(name) ?? { name, lines: [] }
      group.lines.push({ path, text: moveText(path) })
      groups.set(name, group)
    }
    for (const [san, next] of children) {
      game.move(san)
      walk(next, [...path, san], openings[epd(game.fen())]?.split(':')[0] ?? name)
      game.undo()
    }
  }
  walk(root, [], 'Ostalo')
  const found = [...groups.values()].sort((a, b) => b.lines.length - a.lines.length)
  known.set(root, found)
  return found
}
