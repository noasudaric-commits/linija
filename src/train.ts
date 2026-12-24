import { addMove, type Variations } from './variations.ts'

export const starterLines = {
  w: [
    'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7 Qe2 Nd5 c4',
    'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5 Be3 Qf6 c3 Nge7 Bc4',
    'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4 Nc3 Bb4 Be2',
    'e4 e5 Nf3 Nf6 d4 Nxe4 Bd3 d5 Nxe5',
    'e4 e5 Nf3 d6 d4 exd4 Nxd4 Nf6 Nc3',
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3',
    'e4 e6 d4 d5 Nc3',
    'e4 c6 d4 d5 Nc3 dxe4 Nxe4',
    'e4 d5 exd5 Qxd5 Nc3 Qa5 d4',
  ],
  b: [
    'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6 Na3 b5 Nd5 Be7 Bxf6 Bxf6 c3',
    'e4 c5 c3 d5 exd5 Qxd5 d4 Nf6',
    'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6',
    'e4 c5 Nf3 Nc6 Bb5 g6',
    'd4 f5 g3 Nf6 Bg2 e6 Nf3 Be7 O-O O-O c4 d6',
    'd4 f5 Bg5 g6',
    'd4 f5 e4 fxe4 Nc3 Nf6 Bg5 Nc6',
    'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5',
  ],
}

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
