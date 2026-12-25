import { useState } from 'react'
import { reviewCalc, type Calc, type Verdict } from './calc.ts'
import { analyse } from './engine'

const verdicts: [Verdict, string][] = [['better', 'I am better'], ['equal', 'It is equal'], ['worse', 'I am worse']]
const score = (cp: number) => (Math.abs(cp) >= 10000 ? (cp > 0 ? 'mate for you' : 'mate against you') : `${cp > 0 ? '+' : cp < 0 ? '−' : ''}${Math.abs(cp / 100).toFixed(1)}`)

export default function CalcPanel({ calc, onChange, onClose }: { calc: Calc; onChange: (calc: Calc) => void; onClose: () => void }) {
  const [status, setStatus] = useState('')
  const { step, candidates, line, review, shown } = calc

  async function judge(guess: Verdict) {
    setStatus('Stockfish is checking your calculation…')
    try {
      onChange({ ...calc, step: 'review', guess, shown: 0, review: await reviewCalc(calc.fen, candidates, line, (fen) => analyse(fen, 15)) })
      setStatus('')
    } catch { setStatus('Stockfish did not start. Try again.') }
  }

  const name = (v?: Verdict) => (v === 'better' ? 'you are better' : v === 'worse' ? 'you are worse' : 'it is equal')
  const mine = review?.candidates.find((c) => c.san === line[0])
  return (
    <section className="variation-panel" aria-label="Full calculation">
      <p role="status">{status}</p>
      {step === 'pick' && <>
        <p><b>1. Candidates.</b> Click the start and target square of one to three moves worth calculating. Enter a move again to remove it.</p>
        {candidates.length > 0 && <p>Which one will you calculate to the end?</p>}
        <div className="move-toolbar">{candidates.map((san) => <button type="button" key={san} onClick={() => onChange({ ...calc, step: 'line', line: [san] })}>Calculate {san}</button>)}</div>
      </>}
      {step === 'line' && <>
        <p><b>2. Line.</b> The board stays still. Enter the opponent’s reply, your next move and so on, until the position settles.</p>
        <p className="lead">{line.join(' ')}</p>
        <div className="move-toolbar">
          <button type="button" className="primary" disabled={line.length < 2} onClick={() => onChange({ ...calc, step: 'judge' })}>Finish calculation</button>
          <button type="button" onClick={() => onChange(line.length > 1 ? { ...calc, line: line.slice(0, -1) } : { ...calc, step: 'pick', line: [] })}>Take back</button>
        </div>
      </>}
      {step === 'judge' && <>
        <p><b>3. Verdict.</b> How do you stand at the end of the line {line.join(' ')}?</p>
        <div className="move-toolbar">{verdicts.map(([id, label]) => <button type="button" key={id} disabled={Boolean(status)} onClick={() => judge(id)}>{label}</button>)}</div>
        <button type="button" className="quiet" disabled={Boolean(status)} onClick={() => onChange({ ...calc, step: 'line' })}>Keep calculating</button>
      </>}
      {step === 'review' && review && <>
        <p className="lead">{candidates.includes(review.best) ? `The best move, ${review.best}, was among your candidates.` : `The best move, ${review.best}, was not among your candidates.`}</p>
        <div>{[...review.candidates].sort((a, b) => b.cp - a.cp).map((c) => <p key={c.san}><b>{c.san}</b>: {score(c.cp)}{c.san === line[0] && ' (the one you calculated)'}</p>)}
          {!candidates.includes(review.best) && <p><b>{review.best}</b>: {score(review.bestCp)}</p>}</div>
        {review.missed
          ? <p><b>You missed the reply {review.missed.expected}.</b> You calculated {review.missed.assumed}, but {review.missed.expected} is better for the opponent {review.missed.cost >= 5000 ? 'because it decides the game' : `by ${score(review.missed.cost).replace('+', '')} pawns`}.</p>
          : <p>The opponent’s replies in your line were good{mine && Math.abs(mine.cp) < 10000 ? ' or nearly best' : ''}.</p>}
        {review.next && <p>The line stops before the opponent’s reply: Stockfish plays {review.next}.</p>}
        <p>You say: {name(calc.guess)}. Stockfish says: {name(review.verdict)} ({score(review.endCp)}). {calc.guess === review.verdict ? 'You judged it correctly.' : 'The verdicts differ.'}</p>
        <div className="move-toolbar">
          <button type="button" disabled={!shown} onClick={() => onChange({ ...calc, shown: shown - 1 })}>Back</button>
          <button type="button" disabled={shown >= line.length} onClick={() => onChange({ ...calc, shown: shown + 1 })}>Next</button>
          <span>{line.slice(0, shown).join(' ') || 'Starting position'}</span>
        </div>
      </>}
      <button type="button" className={step === 'review' ? 'primary' : 'quiet'} onClick={onClose}>{step === 'review' ? 'Done' : 'Cancel'}</button>
    </section>
  )
}
