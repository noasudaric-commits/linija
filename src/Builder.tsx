import { useEffect, useState } from 'react'
import { Chess } from 'chess.js'
import { analyse } from './engine'
import { candidates, expected, explain, reason, suggest, type Sort } from './candidates'
import { peekable, type Peek } from './peek.ts'
import { beforeMove, fromMate, isMate, showScore } from './score.ts'
import ScorePill from './ScorePill.tsx'
import { plural } from './plural.ts'
import { games, percent, type Result, type Stats } from './explorer.ts'

const known = new Map<string, Record<string, number>>()

function Bar({ r }: { r: Result }) {
  return (
    <span className="wdl" title={`White ${percent(r.white, games(r))}%, draws ${percent(r.draws, games(r))}%, Black ${percent(r.black, games(r))}%`}>
<b>{percent(r.white, games(r))}%</b><b>{percent(r.black, games(r))}%</b>
      <span>{[r.white, r.draws, r.black].map((n, i) => <i key={i} style={{ width: `${(100 * n) / games(r)}%` }} />)}</span>
    </span>
  )
}

/** Dopunjava ocjene za poziciju: prvo najbolji potezi enginea, zatim ostali predloženi. */
async function evaluate(fen: string, others: string[], alive: () => boolean, show: (evals: Record<string, number>) => void) {
  let evals = known.get(fen) ?? {}
  const add = (more: Record<string, number>) => { evals = { ...evals, ...more }; known.set(fen, evals); if (alive()) show(evals) }
  if (!Object.keys(evals).length) {
    const { lines } = await analyse(fen, 14, 5)
    add(Object.fromEntries(lines.map((l) => [new Chess(fen).move({ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), promotion: l.pv[0][4] }).san, l.cp])))
  } else show(evals)
  for (const san of others) {
    if (!alive()) return
    if (san in evals) continue
    const game = new Chess(fen)
    game.move(san)
    add({ [san]: game.isCheckmate() ? fromMate(1) : game.isGameOver() ? 0 : beforeMove((await analyse(game.fen(), 13)).cp) })
  }
}

type Props = {
  fen: string; /** Otvaranje iz naslova. */ family: string; side: 'w' | 'b'; covered: string[]; band: string; costs: Record<string, number>; names: Record<string, string>
  stats?: Stats; masters?: Stats; peers: boolean; active: boolean; reach?: number; onPlay: (san: string) => void; onPeek: (peek: Peek | null) => void
}

const share = (value?: number) => (value === undefined ? '–' : value < 0.01 ? '<1%' : `${Math.round(value * 100)}%`)

/** `stats` su partije po kojima se mjeri uspjeh: tvoj rejting ako je račun povezan, inače majstori. */
export default function Builder({ fen, family, side, covered, band, costs, names, stats, masters, peers, active, reach, onPlay, onPeek }: Props) {
  const [sort, setSort] = useState<Sort>('popular')
  const [found, setFound] = useState<{ fen: string; evals: Record<string, number> }>({ fen: '', evals: {} })
  const [problem, setProblem] = useState('')
  const [all, setAll] = useState(false)
  const turn = fen.split(' ')[1]
  const mine = turn === side
  const over = new Chess(fen).isGameOver()
  const others = [...new Set([...covered, ...(stats?.moves ?? []).slice(0, 10).map((m) => m.san)])].join(' ')

  useEffect(() => {
    if (!active || over) return
    let alive = true
    // Kratka stanka, da brzo listanje poteza ne zatrpa engine.
    const timer = setTimeout(() => {
      evaluate(fen, others.split(' ').filter(Boolean), () => alive, (evals) => { setFound({ fen, evals }); setProblem('') })
        .catch(() => { if (alive) setProblem('Stockfish did not start, so evaluations are missing.') })
    }, 250)
    return () => { alive = false; clearTimeout(timer) }
  }, [fen, others, active, over])

  // Naslov već kaže otvaranje, pa red nosi samo varijaciju.
  const short = (name: string) => (family && name.startsWith(`${family}: `) ? name.slice(family.length + 2) : name)
  const rows = over ? [] : candidates(fen, side, covered, stats, found.fen === fen ? found.evals : {}, sort, masters)
  const shown = all ? rows : rows.filter((r, i) => i < 8 || r.mine)
  const best = mine && !covered.length ? suggest(rows) : undefined
  const why = best ?? (mine ? rows.find((r) => r.mine) : undefined)
  const column = (id: Sort, label: string) => <button type="button" key={id} aria-pressed={sort === id} onClick={() => setSort(id)}>{label}</button>

  return (
    <section className="builder" aria-label={mine ? 'Your moves' : 'Opponent replies'} data-peers={peers || undefined}>
      <div className="row-head" role="group" aria-label="Sort moves">
        <span>{mine ? 'Your move' : 'Opponent’s move'}</span>
        {column('masters', 'Masters')}{peers && column('popular', band)}{column('eval', 'Eval')}{column('score', 'Results')}
      </div>
      {shown.map((r) => {
        const cp = r.cp === undefined ? undefined : turn === 'w' ? r.cp : -r.cp
        const often = !mine && reach !== undefined && r.share ? expected(reach * r.share) : ''
        const few = r.n !== undefined && r.n < 100
        return (
          <button type="button" className="candidate" key={r.san} data-mine={r.mine || undefined} onClick={() => onPlay(r.san)}
            {...peekable(() => onPeek({ on: fen, from: fen, line: [r.san] }), () => onPeek(null))}
            aria-description={r.mine ? 'In your repertoire: play it' : 'Play and add to your repertoire'}>
            <span className="san"><b>{r.mine && '✓ '}{r.san}{r === best && <em>Suggested</em>}</b><small>{short(names[r.san] || r.name)}{few && ' (few games)'}{costs[r.san] && <i>, ~{plural(costs[r.san], 'move', 'moves')} to learn</i>}</small></span>
            <span className="masters">{share(r.masters)}</span>
            {peers && <span>{share(r.share)}</span>}
            <span className={`cp ${cp === undefined ? 'none' : Math.abs(cp) < 5 ? 'even' : cp > 0 ? 'white' : 'black'}`}>{cp === undefined ? '' : isMate(cp) ? <ScorePill cp={cp} /> : showScore(cp)}</span>
            {r.result ? <span className={few ? 'few' : undefined}><Bar r={r.result} /></span> : <span>–</span>}
            {!mine && <span className="told"><span>{explain(fen, r.san)}</span><span title="How often you meet this move in your games, if you play your repertoire">{often}</span></span>}
          </button>
        )
      })}
      {shown.length > 0 && <p className="saved touch-tip">Hold a move to preview it on the board.</p>}
      {rows.length > shown.length && <button type="button" className="quiet" onClick={() => setAll(true)}>Show all ({rows.length})</button>}
      {!rows.length && !over && !problem && <div className="loading" role="status" aria-label="Looking for moves">{[0, 1, 2, 3, 4].map((i) => <i key={i} />)}</div>}
      {!rows.length && (over || problem) && <p>{over ? 'The game is over.' : problem}</p>}
      {rows.length > 0 && problem && <p>{problem}</p>}
      {why && <p className="why">{reason(fen, why, rows)}</p>}
      {Object.keys(costs).length > 0 && <p className="saved">Moves to learn is a rough estimate of the work each choice brings until you reach your coverage goal.</p>}
      {best && <div className="dock"><button type="button" className="primary" onClick={() => onPlay(best.san)}>Add {best.san}</button></div>}
    </section>
  )
}
