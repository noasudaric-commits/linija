import { Chess } from 'chess.js'
import type { Repertoire } from './repertoireStorage.ts'
import { isMark, markOfNag, nags, type Mark } from './marks.ts'
import { addMove, continuations, type Variations } from './variations.ts'

/** Uvozi poteze, podvarijante i komentare. Postojeće grane i komentari ostaju. */
export function importPgn(repertoire: Repertoire, pgn: string) {
  let variations = repertoire.variations
  const notes = { ...repertoire.notes }
  const marks: Record<string, Mark> = { ...repertoire.marks }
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
      } else if (/^(\$\d+|[!?]+)$/.test(token)) {
        const mark = isMark(token) ? token : markOfNag(token)
        if (mark && path.length) marks[path.join(' ')] ??= mark
      } else if (!/^(;.*|\*|1-0|0-1|1\/2-1\/2)$/.test(token)) {
        const suffix = /[!?]+$/.exec(token)?.[0]
        const san = token.replace(/[!?]+$/, '').replace(/^\d+\.+/, '').replace(/^0-0-0/, 'O-O-O').replace(/^0-0/, 'O-O')
        if (!san) continue
        const board = new Chess()
        for (const move of path) board.move(move)
        try {
          const move = board.move(san).san
          variations = addMove(variations, path, move)
          path = [...path, move]
          if (isMark(suffix)) marks[path.join(' ')] ??= suffix
        } catch { failed++; break }
      }
    }
  }
  return { repertoire: { ...repertoire, variations, notes, ...(Object.keys(marks).length ? { marks } : {}) }, failed }
}

export function exportPgn({ variations, notes = {}, marks = {} }: Repertoire): string {
  const comment = (path: string[]) => {
    const text = notes[path.join(' ')]
    return text ? ` {${text.replaceAll('}', ')')}}` : ''
  }
  const move = (path: string[], numbered: boolean) => {
    const ply = path.length - 1
    const number = ply % 2 === 0 ? `${ply / 2 + 1}. ` : numbered ? `${(ply + 1) / 2}... ` : ''
    const mark = marks[path.join(' ')]
    return `${number}${path[ply]}${mark ? ` $${nags[mark]}` : ''}${comment(path)}`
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
  return `[Event "Chesserie repertoire"]\n\n${comment([]).trim()}${line(variations, [], true)} *\n`.replace('\n\n ', '\n\n')
}
