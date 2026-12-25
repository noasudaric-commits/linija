import type { Chess } from 'chess.js'
import Icon from './Icon'
import { emptyFen, newFree, problem, withTurn, type Setup } from './free.ts'

const names = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
const kinds = Object.keys(names) as (keyof typeof names)[]

export default function FreeBoard({ game, setup, onSetup, onPlay, onNew }: { game: Chess; setup: Setup | null; onSetup: (setup: Setup | null) => void; onPlay: (fen: string) => void; onNew: () => void }) {
  if (!setup) {
    const end = game.isCheckmate() ? `Checkmate. ${game.turn() === 'w' ? 'Black' : 'White'} won.` : game.isStalemate() ? 'Stalemate.' : game.isInsufficientMaterial() ? 'Draw: neither side can give mate.' : game.isThreefoldRepetition() ? 'Draw by repetition.' : game.isDraw() ? 'Draw by the 50-move rule.' : ''
    return (
      <section className="variation-panel" aria-label="Free board">
        <p>{end || 'Play the moves for both sides. Turn on the engine under the board if you want its opinion.'}</p>
        <div className="move-toolbar">
          <button type="button" onClick={() => onSetup({ fen: withTurn(game.fen(), game.turn()), brush: '' })}>Set up position</button>
          <button type="button" onClick={onNew}>New game</button>
        </div>
      </section>
    )
  }
  const wrong = problem(setup.fen)
  const turn = setup.fen.split(' ')[1]
  const brush = (id: string) => ({ type: 'button' as const, 'aria-pressed': setup.brush === id, onClick: () => onSetup({ ...setup, brush: id }) })
  return (
    <section className="variation-panel" aria-label="Set up a position">
      <p>{setup.brush === 'x' ? 'Click a piece on the board to remove it.' : setup.brush ? 'Click squares to place the piece. Click it again to remove it.' : 'Drag pieces to move them, or off the board to remove them.'}</p>
      <div className="brushes" role="group" aria-label="Pieces">
        {(['w', 'b'] as const).flatMap((color) => [
          ...kinds.map((type) => <button key={color + type} {...brush(color + type)} aria-label={`${color === 'w' ? 'White' : 'Black'} ${names[type]}`}><span className={`pc ${names[type]} ${color === 'w' ? 'white' : 'black'}`} /></button>),
          color === 'w' ? <button key="move" {...brush('')} aria-label="Move pieces" title="Move pieces"><Icon name="move" /></button> : <button key="x" {...brush('x')} aria-label="Remove pieces" title="Remove pieces"><Icon name="trash" /></button>,
        ])}
      </div>
      <div className="ratings bots" role="group" aria-label="Side to move">
        {(['w', 'b'] as const).map((color) => <button type="button" key={color} aria-pressed={turn === color} onClick={() => onSetup({ ...setup, fen: withTurn(setup.fen, color) })}>{color === 'w' ? 'White to move' : 'Black to move'}</button>)}
      </div>
      <div className="move-toolbar">
        <button type="button" onClick={() => onSetup({ ...setup, fen: emptyFen })}>Clear board</button>
        <button type="button" onClick={() => onSetup({ ...setup, fen: newFree().fen })}>Starting position</button>
      </div>
      {wrong && <p role="status">{wrong}</p>}
      <div className="move-toolbar">
        <button type="button" className="primary" disabled={Boolean(wrong)} onClick={() => onPlay(setup.fen)}>Play from here</button>
        <button type="button" className="quiet" onClick={() => onSetup(null)}>Cancel</button>
      </div>
    </section>
  )
}
