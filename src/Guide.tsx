import { useState } from 'react'
import { levels, type Level } from './guide.ts'
import { starters, type Starter } from './starters.ts'

type Side = 'w' | 'b'
type Props = { side?: Side; onStart: (starter: Starter, level: Level) => void; onGames: (side: Side) => void; onOwn: (side: Side) => void; onCancel?: () => void }

/** Tri pitanja i odmah prva lekcija: boja, razina, otvaranje. */
export default function Guide({ side: first, onStart, onGames, onOwn, onCancel }: Props) {
  const [side, setSide] = useState<Side | undefined>(first)
  const [level, setLevel] = useState<Level>()
  const row = (title: string, small: string, onClick: () => void) => (
    <button type="button" className="row" key={title} onClick={onClick}><span className="san"><b>{title}</b><small>{small}</small></span><span aria-hidden="true">›</span></button>
  )
  const back = level ? () => setLevel(undefined) : side && !first ? () => setSide(undefined) : onCancel
  return (
    <div className="guide" aria-live="polite">
      {!side ? <>
        <h3>1 of 3: Which colour do you want to learn first?</h3>
        <div className="colors">{(['w', 'b'] as const).map((color) => (
          <button type="button" key={color} onClick={() => setSide(color)}><span className={`turn ${color}`} aria-hidden="true" /><span><b>{color === 'w' ? 'White' : 'Black'}</b><small>{color === 'w' ? 'You move first' : 'You answer'}</small></span></button>
        ))}</div>
      </> : !level ? <>
        <h3>{first ? '1 of 2' : '2 of 3'}: How well do you know openings?</h3>
        <div>{(Object.keys(levels) as Level[]).map((id) => row(levels[id].name, levels[id].about, () => setLevel(id)))}</div>
      </> : <>
        <h3>{first ? '2 of 2' : '3 of 3'}: What do you want to play as {side === 'w' ? 'White' : 'Black'}?</h3>
        <div>
          {starters.filter((s) => s.side === side).map((s) => row(s.name, s.about, () => onStart(s, level)))}
          {row('Build from my games', 'The lines you already play on Lichess or Chess.com', () => onGames(side))}
          {row('My own moves', 'Start empty and play them on the board', () => onOwn(side))}
        </div>
      </>}
      {back && <button type="button" className="quiet" onClick={back}>{back === onCancel ? 'Cancel' : 'Back'}</button>}
    </div>
  )
}
