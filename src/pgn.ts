import { Chess } from 'chess.js'
import type { Repertoire } from './repertoireStorage.ts'
import { addMove, continuations, type Variations } from './variations.ts'

/** Uvozi poteze, podvarijante i komentare. Postojeće grane i komentari ostaju. */
export function importPgn(repertoire: Repertoire, pgn: string) {
  let variations = repertoire.variations
  const notes = { ...repertoire.notes }
  let failed = 0
  for (const game of pgn.split(/\n(?=\[Event )/)) {
    if (/\[FEN /.test(game)) { failed++; continue }
    const body = game.replace(/^\s*\[.*\]\s*$/gm, '')
    let path: string[] = []
    const stack: string[][] = []
    for (const token of body.match(/\{[^}]*\}|;[^\n]*|\(|\)|[^\s(){};]+/g) ?? []) {
      if (token.startsWith('{')) {
        const text = token.slice(1, -1).replace(/\[%[^\]]*\]/g, '').trim()
        if (text) notes[path.join(' ')] ??= text
      } else if (token === '(') {
        stack.push(path)
        path = path.slice(0, -1)
      } else if (token === ')') {
        path = stack.pop() ?? []
      } else if (!/^(;.*|\$\d+|[!?]+|\*|1-0|0-1|1\/2-1\/2)$/.test(token)) {
        const san = token.replace(/^\d+\.+/, '').replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O')
        if (!san) continue
        const board = new Chess()
        for (const move of path) board.move(move)
        try {
          const move = board.move(san).san
          variations = addMove(variations, path, move)
          path = [...path, move]
        } catch { failed++; break }
      }
    }
  }
  return { repertoire: { ...repertoire, variations, notes }, failed }
}

export function exportPgn({ variations, notes = {} }: Repertoire): string {
  const comment = (path: string[]) => {
    const text = notes[path.join(' ')]
    return text ? ` {${text.replaceAll('}', ')')}}` : ''
  }
  const move = (path: string[], numbered: boolean) => {
    const ply = path.length - 1
    const number = ply % 2 === 0 ? `${ply / 2 + 1}. ` : numbered ? `${(ply + 1) / 2}... ` : ''
    return `${number}${path[ply]}${comment(path)}`
  }
  const line = (node: Variations, path: string[], numbered: boolean): string => {
    const [main, ...others] = Object.keys(node)
    if (!main) return ''
    let text = ` ${move([...path, main], numbered)}`
    for (const san of others) {
      const next = [...path, san]
      text += ` (${move(next, true)}${line(continuations(variations, next), next, Boolean(comment(next)))})`
    }
    return text + line(node[main], [...path, main], others.length > 0 || Boolean(comment([...path, main])))
  }
  return `[Event "Linija repertoire"]\n\n${comment([]).trim()}${line(variations, [], true)} *\n`.replace('\n\n ', '\n\n')
}
