import { games, type Result } from './explorer.ts'

/** Postoci bijeli, remi, crni; zbroj je uvijek 100. */
export function shares(r: Result): [number, number, number] {
  const n = games(r)
  if (!n) return [0, 0, 0]
  const exact = [r.white, r.draws, r.black].map((x) => (100 * x) / n)
  const whole = exact.map(Math.floor)
  const order = [0, 1, 2].sort((a, b) => exact[b] - whole[b] - (exact[a] - whole[a]))
  for (let i = 0, left = 100 - whole[0] - whole[1] - whole[2]; i < left; i++) whole[order[i]]++
  return whole as [number, number, number]
}
