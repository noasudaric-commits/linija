import { useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { idea } from './candidates'
import { classify } from './classify.ts'
import { analyse } from './engine'
import { labels, ready, reviewRows, summary, type Label, type Look, type Reviewed } from './gamereview.ts'
import type { GameReport } from './games.ts'
import { kindNames } from './insights.ts'
import type { Puzzle } from './backup'

async function build(report: GameReport, progress: (done: number, total: number) => void, stopped: () => boolean): Promise<Reviewed | null> {
  const game = new Chess()
  const fens = [game.fen()]
  for (const san of report.moves) { game.move(san); fens.push(game.fen()) }
  const looks: Look[] = []
  for (const [i, fen] of fens.entries()) {
    if (stopped()) return null
    progress(i, fens.length)
    const position = new Chess(fen)
    if (position.isGameOver()) { looks.push({ cp: position.isCheckmate() ? -10000 : 0, best: '', pv: [] }); continue }
    const { lines, best } = await analyse(fen, 13, 2)
    looks.push({ cp: lines[0]?.cp ?? 0, best, pv: lines[0]?.pv ?? [], second: lines[1]?.cp })
  }
  const done = { fens, looks, rows: reviewRows(report.moves, looks) }
  ready.set(report.id, done)
  return done
}

type Props = { report: GameReport; ply: number; onPly: (ply: number) => void; onReady: () => void; onRetry: (puzzle: Puzzle) => void; onClose: () => void }

export default function GameReview({ report, ply, onPly, onReady, onRetry, onClose }: Props) {
  const [data, setData] = useState(() => ready.get(report.id))
  const [status, setStatus] = useState('')
  const stop = useRef(false)
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (ready.has(report.id)) return
    stop.current = false
    build(report, (done, total) => { if (!stop.current) setStatus(`Stockfish is reviewing the game: ${Math.round((100 * done) / total)}%`) }, () => stop.current)
      .then((found) => { if (found && !stop.current) { setData(found); setStatus(''); onReady() } }, () => setStatus('Stockfish did not start.'))
    return () => { stop.current = true }
  }, [report]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' }) }, [ply])

  const [white, black] = report.title.replace(/ (1-0|0-1|1\/2-1\/2|\*)?$/, '').split(' – ')
  if (!data) return <section className="variation-panel" aria-label="Game review"><p>{report.title}</p><p role="status">{status || 'Preparing the review…'}</p><button type="button" onClick={onClose}>Back to games</button></section>

  const { rows, fens, looks } = data
  const row = rows[ply - 1]
  const mine = ply > 0 && (ply % 2 === 1) === (report.color === 'w')
  const bestSan = row?.best ? new Chess(fens[ply - 1]).move({ from: row.best.slice(0, 2), to: row.best.slice(2, 4), promotion: row.best[4] }).san : ''
  const weak = row && ['inaccuracy', 'mistake', 'miss', 'blunder'].includes(row.label)
  const kind = weak && row.label !== 'inaccuracy' ? classify(fens[ply - 1], fens[ply], looks[ply - 1], looks[ply]) : 'other'
  const percent = (n: number) => `${Math.round(n * 100)}%`
  const why = !row ? '' : row.label === 'book' ? 'A move from a known opening.'
    : weak ? `${bestSan} is better${idea(fens[ply - 1], bestSan) && ` (${idea(fens[ply - 1], bestSan)})`}. Your expected score fell from ${percent(row.before)} to ${percent(row.after)}.${kind !== 'other' ? ` ${kindNames[kind][0]}.` : ''}`
    : [idea(fens[ply - 1], row.san) && `It ${idea(fens[ply - 1], row.san)}.`, bestSan && bestSan !== row.san && `Stockfish’s first choice is ${bestSan}.`, row.label === 'great' && 'The alternatives were clearly weaker.', row.label === 'brilliant' && 'It gives up material and the position stays good.'].filter(Boolean).join(' ')
  const sides = [summary(rows, 'w'), summary(rows, 'b')]
  const points = [0.5, ...rows.map((r) => r.white)]
  const x = (i: number) => (100 * i) / (points.length - 1 || 1)

  return (
    <section className="variation-panel" aria-label="Game review">
      <svg className="graph" viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Evaluation graph, White at the bottom" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); onPly(Math.round(((e.clientX - b.left) / b.width) * rows.length)) }}>
        <path d={`M0 40${points.map((p, i) => `L${x(i)} ${40 - 40 * p}`).join('')}L100 40Z`} />
        <line x1="0" x2="100" y1="20" y2="20" /><line className="now" x1={x(ply)} x2={x(ply)} y1="0" y2="40" />
      </svg>
      {row ? <p className="verdict"><i style={{ background: labels[row.label][2] }}>{labels[row.label][0]}</i><span><b>{row.san}: {labels[row.label][1].toLowerCase()}.</b> {why}</span></p> : <p>Step through the moves with the arrows, or click the graph.</p>}
      <div className="move-toolbar">
        {mine && weak && row.best && <button type="button" onClick={() => onRetry({ fen: fens[ply - 1], best: row.best, played: row.san, game: report.id, why: `From ${report.title}: find a better move.` })}>Try again</button>}
      </div>
      <div className="moves" ref={list}>{rows.map((r, i) => <button type="button" key={i} aria-current={ply === i + 1 ? 'step' : undefined} onClick={() => onPly(i + 1)}><small>{i % 2 ? '' : `${i / 2 + 1}.`}</small>{r.san}<i style={{ color: labels[r.label][2] }} title={labels[r.label][1]}>{labels[r.label][0]}</i></button>)}</div>
      <table className="score">
        <thead><tr><th>Label</th><th>{white}</th><th>{black}</th></tr></thead>
        <tbody>
          <tr><td><b>Accuracy</b></td>{sides.map((s, i) => <td key={i}><b>{s.accuracy.toFixed(1)}%</b></td>)}</tr>
          {(Object.keys(labels) as Label[]).filter((l) => sides.some((s) => s.counts[l])).map((l) => <tr key={l}><td><i style={{ color: labels[l][2] }}>{labels[l][0]}</i> {labels[l][1]}</td>{sides.map((s, i) => <td key={i}>{s.counts[l] ?? 0}</td>)}</tr>)}
        </tbody>
      </table>
      <p className="saved">Labels and accuracy are Linija’s own estimate with Stockfish and can differ from Chess.com and Lichess.</p>
      <button type="button" className="quiet" onClick={onClose}>Back to games</button>
    </section>
  )
}
