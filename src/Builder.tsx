import { useEffect, useState } from 'react'
import { Chess } from 'chess.js'
import { analyse } from './engine'
import { candidates, reason, suggest, type Sort } from './candidates'
import { croatian, plural } from './croatian'
import { games, percent, type Result, type Stats } from './explorer.ts'

const known = new Map<string, Record<string, number>>()

function Bar({ r }: { r: Result }) {
  return (
    <span className="wdl" title={`Bijeli ${percent(r.white, games(r))}%, remi ${percent(r.draws, games(r))}%, crni ${percent(r.black, games(r))}%`}>
      {[r.white, r.draws, r.black].map((n, i) => <i key={i} style={{ width: `${(100 * n) / games(r)}%` }}>{i !== 1 && percent(n, games(r)) >= 27 && `${percent(n, games(r))}%`}</i>)}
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
    add({ [san]: game.isCheckmate() ? 10000 : game.isGameOver() ? 0 : -(await analyse(game.fen(), 13)).cp })
  }
}

type Props = {
  fen: string; side: 'w' | 'b'; covered: string[]; answered: string[]; finished: string[]; costs: Record<string, number>; names: Record<string, string>
  stats?: Stats; masters?: Stats; peers: boolean; active: boolean; onPlay: (san: string) => void
}

const share = (value?: number) => (value === undefined ? '–' : value < 0.01 ? '<1%' : `${Math.round(value * 100)}%`)

/** `stats` su partije po kojima se mjeri uspjeh: tvoj rejting ako je račun povezan, inače majstori. */
export default function Builder({ fen, side, covered, answered, finished, costs, names, stats, masters, peers, active, onPlay }: Props) {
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
        .catch(() => { if (alive) setProblem('Stockfish se nije pokrenuo, pa ocjene nedostaju.') })
    }, 250)
    return () => { alive = false; clearTimeout(timer) }
  }, [fen, others, active, over])

  const rows = over ? [] : candidates(fen, side, covered, stats, found.fen === fen ? found.evals : {}, sort, masters)
  const shown = all ? rows : rows.filter((r, i) => i < 8 || r.mine)
  const best = mine && !covered.length ? suggest(rows) : undefined
  const why = best ?? (mine ? rows.find((r) => r.mine) : undefined)
  const column = (id: Sort, label: string) => <button type="button" key={id} aria-pressed={sort === id} onClick={() => setSort(id)}>{label}</button>

  return (
    <section className="builder" aria-label={mine ? 'Tvoji potezi' : 'Odgovori protivnika'} data-peers={peers || undefined}>
      <div className="row-head" role="group" aria-label="Poredaj poteze">
        <span>{mine ? 'Tvoj potez' : 'Odgovor protivnika'}</span>
        {column('masters', 'Majstori')}{peers && column('popular', 'Igra se')}{column('eval', 'Ocjena')}{mine ? column('score', 'Uspjeh') : <span>Odgovor</span>}
      </div>
      {shown.map((r) => {
        const cp = r.cp === undefined ? undefined : turn === 'w' ? r.cp : -r.cp
        const few = r.n !== undefined && r.n < 100
        const hole = !answered.includes(r.san) && (r.mine || (r.share ?? r.masters ?? 0) >= 0.1)
        return (
          <button type="button" className="candidate" key={r.san} data-mine={r.mine || undefined} onClick={() => onPlay(r.san)}
            title={r.mine ? 'Već je u repertoaru, otvori ga' : 'Dodaj u repertoar'}>
            <span className="san"><b>{r.mine && '✓ '}{r.san}{r === best && <em>Prijedlog</em>}</b><small>{names[r.san] || croatian(r.name)}{few && ' (malo partija)'}{costs[r.san] && <i>, ~{plural(costs[r.san], 'novi potez', 'nova poteza', 'novih poteza')}</i>}</small></span>
            <span className="masters">{share(r.masters)}</span>
            {peers && <span>{share(r.share)}</span>}
            <span className={`cp ${cp === undefined ? 'none' : Math.abs(cp) < 5 ? 'even' : cp > 0 ? 'white' : 'black'}`}>{cp === undefined ? '' : Math.abs(cp) >= 10000 ? 'mat' : Math.abs(cp) < 5 ? '0,0' : `${cp > 0 ? '+' : '−'}${Math.abs(cp / 100).toFixed(1).replace('.', ',')}`}</span>
            {mine ? (r.result ? <span className={few ? 'few' : undefined}><Bar r={r.result} /></span> : <span>–</span>)
              : <span>{answered.includes(r.san) ? finished.includes(r.san) ? '✓ Gotovo' : 'Pokriveno' : hole ? <mark>Rupa</mark> : '–'}</span>}
          </button>
        )
      })}
      {rows.length > shown.length && <button type="button" className="quiet" onClick={() => setAll(true)}>Prikaži sve ({rows.length})</button>}
      {!rows.length && !over && !problem && <div className="loading" role="status" aria-label="Tražim poteze">{[0, 1, 2, 3, 4].map((i) => <i key={i} />)}</div>}
      {!rows.length && (over || problem) && <p>{over ? 'Partija je gotova.' : problem}</p>}
      {rows.length > 0 && problem && <p>{problem}</p>}
      {why && <p className="why">{reason(fen, why, rows)}</p>}
      {Object.keys(costs).length > 0 && <p className="saved">Broj novih poteza je procjena: koliko bi ih otprilike trebao naučiti do svojeg cilja ako odabereš taj potez.</p>}
      {best && <div className="dock"><button type="button" className="primary" onClick={() => onPlay(best.san)}>Dodaj {best.san} u repertoar</button></div>}
    </section>
  )
}
