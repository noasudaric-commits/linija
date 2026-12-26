import { addMove, type Variations } from './variations.ts'
import { cardOf, dueCount, type Cards } from './schedule.ts'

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

/** Put do prve dospjele pozicije na tvom potezu, niz granu s najviše posla; null ako ništa ne čeka. */
export function nextDue(root: Variations, side: 'w' | 'b', cards: Cards, now: number): string[] | null {
  let node = root
  const path: string[] = []
  while (dueCount(node, path, side, cards, now)) {
    const moves = Object.keys(node)
    if ((path.length % 2 === 0) === (side === 'w')) {
      const card = cardOf(cards, side, path, moves)
      if (!card || card.step === 0 || card.due <= now) return path
    }
    const [san] = moves.map((m) => ({ m, due: dueCount(node[m], [...path, m], side, cards, now) })).sort((a, b) => b.due - a.due).map((x) => x.m)
    path.push(san)
    node = node[san]
  }
  return null
}
