import { addMove, type Variations } from './variations.ts'

export function addLines(root: Variations, lines: readonly string[]): Variations {
  return lines.reduce((tree, line) => {
    const moves = line.split(' ')
    return moves.reduce((next, san, i) => addMove(next, moves.slice(0, i), san), tree)
  }, root)
}

/** Protivnikov odgovor: grane s više dospjelih pozicija dolaze češće. */
export function pickReply(node: Variations, weight: (san: string) => number, random = Math.random()) {
  const options = Object.keys(node).map((san) => ({ san, weight: 1 + weight(san) }))
  let left = random * options.reduce((sum, o) => sum + o.weight, 0)
  return options.find((o) => (left -= o.weight) < 0)?.san
}
