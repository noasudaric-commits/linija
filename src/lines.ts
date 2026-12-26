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
  walk(root, [], 'Other')
  const found = [...groups.values()].sort((a, b) => b.lines.length - a.lines.length)
  known.set(root, found)
  return found
}

export type OpeningStart = { name: string; prefix: string[] }

/**
 * Od kojeg se poteza vježba koje otvaranje: onim kojim dobiva ime. Ako se isto ime postiže
 * različitim redoslijedom, svaki je zaseban red, da red nikad ne obuhvati tuđe linije.
 */
export function openingStarts(root: Variations): OpeningStart[] {
  return openingLines(root).flatMap(({ name, lines }) => {
    const prefixes = lines.map(({ path }) => {
      const game = new Chess()
      const named = path.findIndex((san) => { game.move(san); return openings[epd(game.fen())]?.split(':')[0] === name })
      return named < 0 ? path : path.slice(0, named + 1)
    }).sort((a, b) => a.length - b.length)
    const starts: string[][] = []
    for (const prefix of prefixes) if (!starts.some((s) => s.every((san, i) => prefix[i] === san))) starts.push(prefix)
    return starts.map((prefix) => ({ name, prefix }))
  })
}
