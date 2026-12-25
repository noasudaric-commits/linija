import { Fragment, useEffect, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { idea } from './candidates'
import { classify } from './classify.ts'
import { analyse } from './engine'
import Badge from './Badge.tsx'
import LineMoves from './LineMoves.tsx'
import { after, peekable, type Peek } from './peek.ts'
import { mated } from './score.ts'
import ScorePill from './ScorePill.tsx'
import { byLoss, doubtful, expected, labels, ready, reviewRows, summary, type Label, type Look, type Reviewed } from './gamereview.ts'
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
    if (position.isGameOver()) { looks.push({ cp: position.isCheckmate() ? -mated : 0, best: '', pv: [] }); continue }
    looks.push(await see(fen, 13))
  }
  let rows = reviewRows(report.moves, looks)
  // Žrtve plitka analiza često krivo ocijeni, pa se pozicije prije i poslije njih gledaju dublje.
  for (const ply of doubtful(rows, fens).slice(0, 8)) {
    for (const at of [ply, ply + 1]) {
      if (stopped()) return null
      if (!new Chess(fens[at]).isGameOver()) looks[at] = await see(fens[at], 18)
    }
  }
  rows = reviewRows(report.moves, looks)
  const done = { fens, looks, rows }
  ready.set(report.id, done)
  return done
}

async function see(fen: string, depth: number): Promise<Look> {
  const { lines, best } = await analyse(fen, depth, 2)
  return { cp: lines[0]?.cp ?? 0, best, pv: lines[0]?.pv ?? [], second: lines[1]?.cp }
}

const sans = (fen: string, pv: string[]) => {
  const game = new Chess(fen)
  return pv.slice(0, 8).map((m) => game.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san)
}
/** Oznake koje se ističu u popisu poteza; ostale bi samo smetale. */
const loud: Label[] = ['brilliant', 'great', 'inaccuracy', 'mistake', 'miss', 'blunder']
const weakLabels: Label[] = ['inaccuracy', 'mistake', 'miss', 'blunder']

const tried = new Map<string, Look>()
async function lookAt(fen: string): Promise<Look> {
  const known = tried.get(fen)
  if (known) return known
  const position = new Chess(fen)
  const found = position.isGameOver() ? { cp: position.isCheckmate() ? -mated : 0, best: '', pv: [] } : await see(fen, 15)
  tried.set(fen, found)
  return found
}

type TriedProps = { from: string; extra: string[]; fen: string; onPeek: (peek: Peek | null) => void; onExtra: (line: string[]) => void; onBack: () => void }

/** Probna linija iz partije: ocjena zadnjeg poteza i najbolji nastavak. */
function Tried({ from, extra, fen, onPeek, onExtra, onBack }: TriedProps) {
  const [found, setFound] = useState<{ fen: string; now: Look; label: Label } | null>(null)
  const [problem, setProblem] = useState(false)
  const line = extra.join(' ')
  useEffect(() => {
    let alive = true
    const before = after(from, line.split(' ').slice(0, -1)).fen()
    const timer = setTimeout(() => {
      void (async () => {
        const [was, now] = [await lookAt(before), await lookAt(fen)]
        const move = new Chess(before).move(line.split(' ').at(-1)!)
        const best = move.from + move.to + (move.promotion ?? '') === was.best
        if (alive) { setFound({ fen, now, label: best ? 'best' : byLoss(Math.max(0, expected(was.cp) - (1 - expected(now.cp)))) }); setProblem(false) }
      })().catch(() => { if (alive) setProblem(true) })
    }, 200)
    return () => { alive = false; clearTimeout(timer) }
  }, [from, line, fen])
  const ready = found?.fen === fen ? found : null
  const cp = ready ? ready.now.cp * (fen.split(' ')[1] === 'w' ? 1 : -1) : 0
  return <>
    <div className="verdict">{ready && <Badge label={ready.label} />}<span><b>{ready ? `${extra.at(-1)}: ${labels[ready.label][0].toLowerCase()}` : extra.at(-1)}</b><p>{problem ? 'Stockfish did not start.' : ready ? 'You are trying a line that was not played.' : 'Stockfish is looking at your move…'}</p></span>{ready && <ScorePill cp={cp} />}</div>
    <div className="best-line"><small>Your line</small><LineMoves on={fen} from={from} line={extra} onPeek={onPeek} onPlay={onExtra} /></div>
    {ready && ready.now.pv.length > 0 && <div className="best-line"><small>Best reply</small><LineMoves on={fen} from={fen} line={sans(fen, ready.now.pv)} onPeek={onPeek} onPlay={(next) => onExtra([...extra, ...next])} /></div>}
    <div className="move-toolbar"><button type="button" className="primary" onClick={onBack}>Back to the game</button></div>
  </>
}

type Props = { report: GameReport; ply: number; extra: string[]; fen: string; onPeek: (peek: Peek | null) => void; onLine: (ply: number, extra: string[]) => void; onPly: (ply: number) => void; onReady: () => void; onRetry: (puzzle: Puzzle) => void; onClose: () => void }

export default function GameReview({ report, ply, extra, fen, onPeek, onLine, onPly, onReady, onRetry, onClose }: Props) {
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
  // Lista se samo popis poteza, a ne cijela ploha, da objašnjenje ostane vidljivo.
  useEffect(() => {
    const [box, now] = [list.current, list.current?.querySelector<HTMLElement>('[aria-current]')]
    if (box) box.scrollTop = now ? now.offsetTop - box.offsetTop - box.clientHeight / 2 : 0
  }, [ply])

  const [white, black] = report.title.replace(/ (1-0|0-1|1\/2-1\/2|\*)?$/, '').split(' – ')
  if (!data) return <section className="variation-panel" aria-label="Game review"><p>{report.title}</p><p role="status">{status || 'Preparing the review…'}</p><button type="button" onClick={onClose}>Back to games</button></section>

  const { rows, fens, looks } = data
  const row = rows[ply - 1]
  const mine = ply > 0 && (ply % 2 === 1) === (report.color === 'w')
  const bestSan = row?.best ? new Chess(fens[ply - 1]).move({ from: row.best.slice(0, 2), to: row.best.slice(2, 4), promotion: row.best[4] }).san : ''
  const weak = row && weakLabels.includes(row.label)
  const kind = weak && row.label !== 'inaccuracy' ? classify(fens[ply - 1], fens[ply], looks[ply - 1], looks[ply]) : 'other'
  const percent = (n: number) => `${Math.round(n * 100)}%`
  const why = !row ? '' : row.label === 'book' ? 'A move from a known opening.'
    : weak ? `${bestSan} is better${idea(fens[ply - 1], bestSan) && ` (${idea(fens[ply - 1], bestSan)})`}. The expected score fell from ${percent(row.before)} to ${percent(row.after)}.${kind !== 'other' ? ` ${kindNames[kind][0]}.` : ''}`
    : [idea(fens[ply - 1], row.san) && `It ${idea(fens[ply - 1], row.san)}.`, bestSan && bestSan !== row.san && `Stockfish’s first choice is ${bestSan}.`, row.label === 'great' && 'It was the move that decided the outcome here: everything else was clearly weaker.', row.label === 'brilliant' && `A sound sacrifice: the opponent can take the piece, ${row.after >= 0.7 ? 'and the sacrifice still wins.' : 'and the position still holds.'}`].filter(Boolean).join(' ')
  const sides = [summary(rows, 'w'), summary(rows, 'b')]
  const points = [0.5, ...rows.map((r) => r.white)]
  const x = (i: number) => (100 * i) / (points.length - 1 || 1)
  const cp = looks[ply].cp * (fens[ply].split(' ')[1] === 'w' ? 1 : -1)
  const article = row && (['best', 'great'].includes(row.label) ? row.label === 'best' ? 'is the best move' : 'is a great move' : row.label === 'book' ? 'is a book move' : ['excellent', 'inaccuracy'].includes(row.label) ? `is ${row.label === 'excellent' ? 'excellent' : 'an inaccuracy'}` : ['brilliant', 'good'].includes(row.label) ? `is ${row.label}` : `is a ${row.label}`)
  const bestLine = weak || (bestSan && bestSan !== row?.san) ? sans(fens[ply - 1], looks[ply - 1].pv) : []

  return (
    <section className="variation-panel review" aria-label="Game review">
      {extra.length > 0 ? <Tried key={ply} from={fens[ply]} extra={extra} fen={fen} onPeek={onPeek} onExtra={(line) => onLine(ply, line)} onBack={() => onPly(ply)} />
        : row ? <div className="verdict" key={ply}><Badge label={row.label} /><span><b>{row.san} {article}</b>{why && <p>{why}</p>}</span><ScorePill cp={cp} /></div>
        : <div className="players">{[white, black].map((name, i) => <div key={i}><span><i className={`turn ${i ? 'b' : 'w'}`} aria-hidden="true" />{name}</span><b>{sides[i].accuracy.toFixed(1)}</b><small>Accuracy</small></div>)}</div>}
      {bestLine.length > 0 && !extra.length && <div className="best-line"><small>Best line</small><LineMoves on={fen} from={fens[ply - 1]} line={bestLine} onPeek={onPeek} onPlay={(line) => onLine(ply - 1, line)} /></div>}
      <div className="move-toolbar">
        {ply === 0 && <button type="button" className="primary" onClick={() => onPly(1)}>Start review</button>}
        {mine && weak && row.best && <button type="button" className="primary" onClick={() => onRetry({ fen: fens[ply - 1], best: row.best, played: row.san, game: report.id, why: `From ${report.title}: find a better move.` })}>Try again</button>}
      </div>
      <svg className="graph" viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Evaluation graph, White at the bottom" onClick={(e) => { const b = e.currentTarget.getBoundingClientRect(); onPly(Math.round(((e.clientX - b.left) / b.width) * rows.length)) }}>
        <path d={`M0 40${points.map((p, i) => `L${x(i)} ${40 - 40 * p}`).join('')}L100 40Z`} />
        <line x1="0" x2="100" y1="20" y2="20" /><line className="now" x1={x(ply)} x2={x(ply)} y1="0" y2="40" />
        {rows.map((r, i) => loud.includes(r.label) && r.label !== 'inaccuracy' && <path key={i} className="spot" d={`M${x(i + 1)} ${40 - 40 * r.white}h0`} style={{ stroke: labels[r.label][1] }} />)}
      </svg>
      {ply === 0 && <div className="tally">
        {(Object.keys(labels) as Label[]).map((l) => <div key={l} data-none={!sides.some((s) => s.counts[l]) || undefined}><span>{labels[l][0]}</span><b style={{ color: labels[l][1] }}>{sides[0].counts[l] ?? 0}</b><Badge label={l} /><b style={{ color: labels[l][1] }}>{sides[1].counts[l] ?? 0}</b></div>)}
      </div>}
      <div className="moves" ref={list}>{rows.map((r, i) => <Fragment key={i}>{i % 2 === 0 && <small>{i / 2 + 1}.</small>}<button type="button" aria-current={ply === i + 1 ? 'step' : undefined} {...peekable(() => onPeek({ on: fen, from: fens[i], line: [r.san] }), () => onPeek(null))} onClick={() => onPly(i + 1)}>{r.san}{loud.includes(r.label) && <Badge label={r.label} />}</button></Fragment>)}</div>
      {ply > 0 && <button type="button" className="quiet" onClick={() => onPly(0)}>Show the summary</button>}
      {!extra.length && <p className="saved">Play any move on the board to see what would have happened. The game itself does not change.</p>}
      <p className="saved">Labels follow the rules Chess.com has published. Their exact limits depend on rating and are not public, so results can differ.</p>
      <button type="button" className="quiet" onClick={onClose}>Back to games</button>
    </section>
  )
}
