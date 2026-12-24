import { useState } from 'react'
import { reviewCalc, type Calc, type Verdict } from './calc.ts'
import { analyse } from './engine'

const verdicts: [Verdict, string][] = [['better', 'Bolje stojim'], ['equal', 'Podjednako je'], ['worse', 'Lošije stojim']]
const score = (cp: number) => (Math.abs(cp) >= 10000 ? (cp > 0 ? 'mat za tebe' : 'mat protiv tebe') : `${cp > 0 ? '+' : cp < 0 ? '−' : ''}${Math.abs(cp / 100).toFixed(1).replace('.', ',')}`)

export default function CalcPanel({ calc, onChange, onClose }: { calc: Calc; onChange: (calc: Calc) => void; onClose: () => void }) {
  const [status, setStatus] = useState('')
  const { step, candidates, line, review, shown } = calc

  async function judge(guess: Verdict) {
    setStatus('Stockfish provjerava tvoj izračun…')
    try {
      onChange({ ...calc, step: 'review', guess, shown: 0, review: await reviewCalc(calc.fen, candidates, line, (fen) => analyse(fen, 15)) })
      setStatus('')
    } catch { setStatus('Stockfish se nije pokrenuo. Pokušaj ponovno.') }
  }

  const name = (v?: Verdict) => (v === 'better' ? 'stojiš bolje' : v === 'worse' ? 'stojiš lošije' : 'podjednako je')
  const mine = review?.candidates.find((c) => c.san === line[0])
  return (
    <section className="variation-panel" aria-label="Potpuni izračun">
      <p role="status">{status}</p>
      {step === 'pick' && <>
        <p><b>1. Kandidati.</b> Klikni polazno i odredišno polje jednog do tri poteza koja vrijedi izračunati. Ponovni klik na isti potez briše ga.</p>
        {candidates.length > 0 && <p>Koji ćeš izračunati do kraja?</p>}
        <div className="move-toolbar">{candidates.map((san) => <button type="button" key={san} onClick={() => onChange({ ...calc, step: 'line', line: [san] })}>Računaj {san}</button>)}</div>
      </>}
      {step === 'line' && <>
        <p><b>2. Linija.</b> Ploča miruje. Unesi protivnikov odgovor, svoj sljedeći potez i tako dalje, sve dok se položaj ne smiri.</p>
        <p className="lead">{line.join(' ')}</p>
        <div className="move-toolbar">
          <button type="button" className="primary" disabled={line.length < 2} onClick={() => onChange({ ...calc, step: 'judge' })}>Gotov izračun</button>
          <button type="button" onClick={() => onChange(line.length > 1 ? { ...calc, line: line.slice(0, -1) } : { ...calc, step: 'pick', line: [] })}>Vrati potez</button>
        </div>
      </>}
      {step === 'judge' && <>
        <p><b>3. Procjena.</b> Kako stojiš na kraju linije {line.join(' ')}?</p>
        <div className="move-toolbar">{verdicts.map(([id, label]) => <button type="button" key={id} disabled={Boolean(status)} onClick={() => judge(id)}>{label}</button>)}</div>
        <button type="button" className="quiet" disabled={Boolean(status)} onClick={() => onChange({ ...calc, step: 'line' })}>Još računam</button>
      </>}
      {step === 'review' && review && <>
        <p className="lead">{candidates.includes(review.best) ? `Najbolji potez ${review.best} bio je među tvojim kandidatima.` : `Najbolji potez ${review.best} nije bio među tvojim kandidatima.`}</p>
        <div>{[...review.candidates].sort((a, b) => b.cp - a.cp).map((c) => <p key={c.san}><b>{c.san}</b>: {score(c.cp)}{c.san === line[0] && ' (računao si ovaj)'}</p>)}
          {!candidates.includes(review.best) && <p><b>{review.best}</b>: {score(review.bestCp)}</p>}</div>
        {review.missed
          ? <p><b>Promakao ti je protivnikov odgovor {review.missed.expected}.</b> Računao si {review.missed.assumed}, a {review.missed.expected} je za protivnika bolji {review.missed.cost >= 5000 ? 'jer odlučuje partiju' : `za ${score(review.missed.cost).replace('+', '')} pješaka`}.</p>
          : <p>Protivnikovi odgovori u tvojoj liniji bili su dobri{mine && Math.abs(mine.cp) < 10000 ? ' ili gotovo najbolji' : ''}.</p>}
        {review.next && <p>Linija staje prije protivnikova odgovora: Stockfish igra {review.next}.</p>}
        <p>Ti kažeš: {name(calc.guess)}. Stockfish kaže: {name(review.verdict)} ({score(review.endCp)}). {calc.guess === review.verdict ? 'Točno si procijenio.' : 'Procjena se razlikuje.'}</p>
        <div className="move-toolbar">
          <button type="button" disabled={!shown} onClick={() => onChange({ ...calc, shown: shown - 1 })}>Potez natrag</button>
          <button type="button" disabled={shown >= line.length} onClick={() => onChange({ ...calc, shown: shown + 1 })}>Potez naprijed</button>
          <span>{line.slice(0, shown).join(' ') || 'Početni položaj'}</span>
        </div>
      </>}
      <button type="button" className={step === 'review' ? 'primary' : 'quiet'} onClick={onClose}>{step === 'review' ? 'Završi' : 'Odustani'}</button>
    </section>
  )
}
