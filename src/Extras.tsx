const start = { q: 1, r: 2, b: 2, n: 2, p: 8 }
const value = { q: 9, r: 5, b: 3, n: 3, p: 1 }
const icon = { q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }

/** Traka igrača uz ploču: tko igra, što je uzeo i prednost. */
export function PlayerBar({ fen, color, me, rival = 'Opponent' }: { fen: string; color: 'w' | 'b'; me: 'w' | 'b'; rival?: string }) {
  const [board, turn] = fen.split(' ')
  let taken = ''
  let lead = 0
  for (const type of Object.keys(start) as (keyof typeof start)[]) {
    const count = (letter: string) => board.split(letter).length - 1
    const [mine, theirs] = color === 'w' ? [type.toUpperCase(), type] : [type, type.toUpperCase()]
    taken += icon[type].repeat(Math.max(0, start[type] - count(theirs)))
    lead += (count(mine) - count(theirs)) * value[type]
  }
  return (
    <div className={`player ${turn === color ? 'active' : ''}`}>
      <span className={`avatar ${color}`} aria-hidden="true">♞</span>
      <span><b>{color === me ? 'You' : rival}</b> ({color === 'w' ? 'white' : 'black'})<small>{taken}{lead > 0 && ` +${lead}`}</small></span>
    </div>
  )
}

export function Confetti() {
  return (
    <div className="confetti" aria-hidden="true">
      {Array.from({ length: 36 }, (_, i) => <i key={i} style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 9) * 0.07}s`, background: ['#6ea3ff', '#dfe7f2', '#2f6fd8', '#8fb8d8'][i % 4] }} />)}
    </div>
  )
}
