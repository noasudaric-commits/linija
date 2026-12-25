/** Mat u n poteza zapisan je kao ±(20000 − n), pa je brži mat uvijek bolji, a svaka provjera „barem 10000” vrijedi za sve matove. */
export const mated = 20000
export const fromMate = (n: number) => (n > 0 ? mated - n : -mated - n)
export const isMate = (cp: number) => Math.abs(cp) >= 10000

/** Ocjena poteza iz ocjene pozicije nakon njega: do mata je tada jedan potez više. */
export const beforeMove = (after: number) => (-after >= 10000 ? -after - 1 : -after)

/** Zapis kao na Chess.comu: +0.4, a za mat M4. Strana koja matira vidi se po boji pločice. */
export function showScore(cp: number): string {
  if (Math.abs(cp) >= mated) return cp > 0 ? '1-0' : '0-1'
  if (isMate(cp)) return `M${mated - Math.abs(cp)}`
  return Math.abs(cp) < 5 ? '0.0' : `${cp > 0 ? '+' : '−'}${Math.abs(cp / 100).toFixed(1)}`
}

export const scoreText = (cp: number) => (isMate(cp) && Math.abs(cp) < mated ? `${cp > 0 ? 'White' : 'Black'} mates in ${mated - Math.abs(cp)}` : showScore(cp))
