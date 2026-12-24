import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { login, loginProblem, logout, readAccount, readToken, tokenKey } from './account'
import Builder from './Builder'
import { allRatings, allSpeeds, fetchStats, filterText, games, readFilter, statsKey, type Filter, type Stats } from './explorer.ts'
import Autofill from './Autofill.tsx'
import { estimateMoves, reachOf } from './autofill.ts'
import Coverage from './Coverage.tsx'
import { saveFile } from './download'
import { analyseCoverage, goalKey, readGoal, under } from './coverage.ts'
import type { Variations } from './variations'

type Cache = Record<string, Stats>
const load = (): Cache => { try { return JSON.parse(localStorage.getItem('linija:stats') ?? '{}') } catch { return {} } }
const at = (path: string[]) => { const game = new Chess(); for (const san of path) game.move(san); return game.fen() }

type Props = { active: boolean; history: string[]; variations: Variations; side: 'w' | 'b'; covered: string[]; answered: string[]; names: Record<string, string>; onPlay: (san: string) => void; onGrow: (variations: Variations) => void; onOpen: (path: string[]) => void }

export default function Explorer({ active, history, variations, side, covered, answered, names, onPlay, onGrow, onOpen }: Props) {
  const [cache, setCache] = useState(load)
  const latest = useRef(cache)
  const stop = useRef(false)
  const [token, setToken] = useState(readToken)
  const [account, setAccount] = useState(readAccount)
  const [filter, setFilter] = useState(() => readFilter(localStorage.getItem('linija:filter')))
  const [problem, setProblem] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const local = !window.claude
  const fen = at(history)
  const source: Filter | null = token ? filter : null
  const statsFor = (path: string[]) => cache[statsKey(source, at(path))]
  const [goal, setGoal] = useState(() => readGoal(localStorage))
  // Izračun ne ovisi o trenutnoj poziciji, pa listanje poteza ne čeka na njega.
  const report = useMemo(() => analyseCoverage(variations, side, (path) => cache[statsKey(token ? filter : null, at(path))], goal), [variations, side, cache, token, filter, goal])
  const finished = covered.filter((san) => { const { gaps, missing } = under([...history, san], report.gaps, report.missing); return !gaps && !missing })
  const masters = cache[statsKey(null, fen)]
  const stats = cache[statsKey(source, fen)]
  // Majstori i tvoj rejting dolaze sami, jedan za drugim; nakon greške čeka da korisnik nešto promijeni.
  const wanted = !masters ? 'masters' : !stats ? 'peers' : ''
  useEffect(() => {
    if (!active || !local || !wanted || problem) return
    let alive = true
    const from = wanted === 'masters' ? null : filter
    const timer = setTimeout(() => {
      fetchStats(fen, from, token.trim()).then(
        (found) => store({ ...latest.current, [statsKey(from, fen)]: found }),
        (error) => { if (alive) setProblem(error.message) })
    }, 350)
    return () => { alive = false; clearTimeout(timer) }
  }, [active, local, wanted, problem, fen, filter, token])

  function changeFilter(kind: keyof Filter, id: string) {
    const list = filter[kind].includes(id) ? filter[kind].filter((x) => x !== id) : [...filter[kind], id]
    if (!list.length) return
    const next = readFilter(JSON.stringify({ ...filter, [kind]: list }))
    setFilter(next)
    setProblem('')
    try { localStorage.setItem('linija:filter', JSON.stringify(next)) } catch { /* izbor vrijedi do osvježavanja */ }
  }

  function store(next: Cache) {
    latest.current = next
    setCache(next)
    try { localStorage.setItem('linija:stats', JSON.stringify(next)) } catch { setStatus('Nema mjesta za spremanje statistike.') }
  }

  /** Jedna pozicija, s razmakom koji Lichess podnosi. */
  async function loadPath(path: string[]) {
    const f = at(path)
    const found = await fetchStats(f, source, token.trim())
    store({ ...latest.current, [statsKey(source, f)]: found })
    await new Promise((r) => setTimeout(r, 500))
  }

  // Za tri najčešća izbora dohvaća i odgovore protivnika, da procjena novih poteza ima podlogu.
  const mine = (history.length % 2 === 0) === (side === 'w')
  const lookahead = mine && !covered.length ? (stats?.moves ?? []).slice(0, 3).map((m) => m.san) : []
  const absent = lookahead.find((san) => !statsFor([...history, san]))
  const absentPath = absent ? [...history, absent].join(' ') : ''
  useEffect(() => {
    if (!active || !local || wanted || problem || busy || !absentPath) return
    let alive = true
    const f = at(absentPath.split(' '))
    const timer = setTimeout(() => {
      fetchStats(f, token ? filter : null, token.trim()).then(
        (found) => store({ ...latest.current, [statsKey(token ? filter : null, f)]: found }),
        (error) => { if (alive) setProblem(error.message) })
    }, 600)
    return () => { alive = false; clearTimeout(timer) }
  }, [active, local, wanted, problem, busy, absentPath, filter, token])
  const reach = mine ? reachOf(history, side, statsFor) : undefined
  const costs = Object.fromEntries(lookahead.flatMap((san) => { const next = statsFor([...history, san]); return next && reach !== undefined ? [[san, 1 + estimateMoves(next, reach, goal)]] : [] }))

  /** Preuzima točno one pozicije koje pokrivenost treba; svaki odgovor suzi ili proširi popis. */
  async function download() {
    setBusy(true)
    stop.current = false
    try {
      const lookup = (path: string[]) => latest.current[statsKey(source, at(path))]
      for (let count = 1; !stop.current; count++) {
        const { missing } = analyseCoverage(variations, side, lookup, goal)
        if (!missing.length) break
        setStatus(`Preuzimam ${count}. poziciju, poznato je još ${missing.length - 1}.`)
        const f = at(missing[0])
        const found = await fetchStats(f, source, token.trim())
        store({ ...latest.current, [statsKey(source, f)]: found })
        // Lichess ograničava broj zahtjeva po računu.
        if (missing.length > 1) await new Promise((r) => setTimeout(r, 1500))
      }
      setStatus(stop.current ? 'Zaustavljeno. Preuzeto je spremljeno.' : 'Statistika je potpuna.')
    } catch (error) {
      setStatus(error instanceof Error ? `${error.message} Preuzeto je spremljeno, pa možeš nastaviti.` : 'Preuzimanje nije uspjelo.')
    }
    setBusy(false)
  }
  useEffect(() => () => { stop.current = true }, [])

  return (
    <>
    <div data-pane="moves">
      {token ? (
        <details className="filter">
          <summary>{filterText(filter)}</summary>
          <fieldset><legend>Rejting</legend>{allRatings.map((x) => <label key={x}><input type="checkbox" checked={filter.ratings.includes(x)} onChange={() => changeFilter('ratings', x)} />{x === '0' ? 'do 999' : x === '2500' ? '2500+' : x}</label>)}</fieldset>
          <fieldset><legend>Tempo</legend>{Object.entries(allSpeeds).map(([x, label]) => <label key={x}><input type="checkbox" checked={filter.speeds.includes(x)} onChange={() => changeFilter('speeds', x)} />{label}</label>)}</fieldset>
        </details>
      ) : local && <p className="filter">Baza majstora. <button type="button" className="quiet" onClick={() => void login()}>Poveži Lichess za svoj rejting</button></p>}
      {problem ? <p className="filter">{problem} <button type="button" className="quiet" onClick={() => setProblem('')}>Pokušaj ponovno</button>{token && <button type="button" className="quiet" onClick={() => void login()}>Poveži Lichess</button>}</p>
        : stats && !games(stats) && <p className="filter">Za ovu poziciju nema partija.</p>}
      <Builder fen={fen} side={side} covered={covered} answered={answered} finished={finished} costs={costs} names={names} stats={stats} masters={masters} peers={Boolean(token)} active={active} onPlay={onPlay} />
    </div>
    <div data-pane="stats">
    <Coverage variations={variations} side={side} report={report} goal={goal} onOpen={onOpen}
      onGoal={(next) => { setGoal(next); try { localStorage.setItem(goalKey, String(next)) } catch { /* vrijedi do osvježavanja */ } }} />
    <details open>
      <summary>Statistika za cijeli repertoar</summary>
      <p>{token ? filterText(filter) : 'Baza majstora'}</p>
      {loginProblem() && <p>{loginProblem()}</p>}
      {local ? (
        <>
        <div className="move-toolbar">
          {token
            ? <button type="button" onClick={() => { void logout(); setToken(''); setAccount('') }}>Odspoji Lichess{account && ` (${account})`}</button>
            : <button type="button" onClick={() => void login()}>Poveži Lichess</button>}
          {busy ? <button type="button" onClick={() => { stop.current = true }}>Zaustavi</button> : <button type="button" onClick={() => void download()}>Preuzmi za cijeli repertoar</button>}
          <button type="button" onClick={() => saveFile('linija-statistika.json', JSON.stringify(cache))}>Izvezi statistiku</button>
        </div>
        {!token && <input type="password" aria-label="Token s Lichessa" placeholder="Ili zalijepi token s Lichessa pa pritisni Enter"
          onKeyDown={(e) => { if (e.key === 'Enter') { const value = e.currentTarget.value.trim(); localStorage.setItem(tokenKey, value); setToken(value); setProblem('') } }} />}
        </>
      ) : <p>Ova stranica ne može zvati Lichess: preuzmi statistiku u lokalnoj verziji i uvezi datoteku.</p>}
      <label className="file-button">Uvezi statistiku
        <input type="file" accept=".json" onChange={async (e) => {
          try {
            const data: Cache = JSON.parse((await e.target.files?.[0]?.text()) ?? '')
            if (!Object.values(data).every((s) => Array.isArray(s.moves) && Number.isFinite(games(s)))) throw new Error()
            store({ ...latest.current, ...data })
            setStatus('Statistika je uvezena.')
          } catch { setStatus('Datoteka nije ispravna.') }
        }} />
      </label>
      <p role="status">{status}</p>
    </details>
    {local && <Autofill key={side} variations={variations} side={side} goal={goal} fenAt={at} known={(path) => latest.current[statsKey(source, at(path))]} load={loadPath} onGrow={onGrow} />}
    </div>
    </>
  )
}
