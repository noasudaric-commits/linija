import { useState } from 'react'
import { analyseCoverage } from './coverage'
import { plural } from './croatian'
import type { Stats } from './explorer.ts'
import type { Variations } from './variations'

type Props = { variations: Variations; side: 'w' | 'b'; statsFor: (path: string[]) => Stats | undefined; onOpen: (path: string[]) => void }

export default function Coverage({ variations, side, statsFor, onOpen }: Props) {
  const [goal, setGoal] = useState(100)
  const { done, unknown, gaps } = analyseCoverage(variations, side, statsFor, goal)
  const biggest = gaps[0]
  if (!Object.keys(variations).length) return null

  return (
    <div className="coverage">
      <span><b>Pokrivenost repertoara</b><b>{unknown ? 'najmanje ' : ''}{Math.floor(done * 100)}%</b></span>
      <span className="meter"><i style={{ width: `${done * 100}%` }} /></span>
      <label>Računaj pozicije češće od: <select value={goal} onChange={(e) => setGoal(Number(e.target.value))}>
        <option value={25}>svaka 25.</option><option value={100}>svaka 100.</option><option value={300}>svaka 300.</option>
      </select></label>
      {biggest && (
        <button type="button" onClick={() => onOpen(biggest.path)}>
          Najveća rupa: {biggest.reply} (otprilike svaka {Math.round(1 / biggest.reach)}. partija)
        </button>
      )}
      {unknown > 0 && <small>Nedostaje statistika: {plural(unknown, 'pozicija', 'pozicije', 'pozicija')}. Preuzmi je gumbom ispod.</small>}
    </div>
  )
}
