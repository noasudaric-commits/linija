import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { login, loginProblem, readToken } from './account'
import Builder from './Builder'
import Unassisted from './Unassisted.tsx'
import type { Evaluation } from './engine'
import { openings } from './openings.ts'
import { allRatings, allSpeeds, epd, fetchStats, filterText, games, needsSignIn, readFilter, statsKey, type Filter, type Stats } from './explorer.ts'
import { bandKey, bandText, localStats, readBand, sampleMonth, sampleText } from './local.ts'
import Autofill from './Autofill.tsx'
import { estimateMoves, reachOf } from './autofill.ts'
import Coverage from './Coverage.tsx'
import { saveFile } from './download'
import { analyseCoverage, goalKey, readGoal } from './coverage.ts'
import type { Peek } from './peek.ts'
import type { Variations } from './variations'

type Cache = Record<string, Stats>
const load = (): Cache => { try { return JSON.parse(localStorage.getItem('linija:stats') ?? '{}') } catch { return {} } }
const ratingName = (x: string) => (x === '0' ? '<1000' : x === '2500' ? '2500+' : x)
const at = (path: string[]) => { const game = new Chess(); for (const san of path) game.move(san); return game.fen() }

const none: Stats = { white: 0, draws: 0, black: 0, moves: [] }
/** Rezultati iz ugrađenog uzorka; `null` je pozicija koje u njemu nema. */
type Own = Record<string, Stats | null>
const ownKey = (band: string, path: string[]) => `${band}|${path.join(' ')}`

type Props = { counting: boolean; assisted: boolean; onAssisted: (next: boolean) => void; best?: Evaluation; bestLines: { cp: number; line: string[] }[]; onPlayLine: (line: string[]) => void; onPeek: (peek: Peek | null) => void; active: boolean; history: string[]; variations: Variations; side: 'w' | 'b'; covered: string[]; names: Record<string, string>; onPlay: (san: string) => void; onGrow: (variations: Variations) => void; onOpen: (path: string[]) => void }

export default function Explorer({ counting, assisted, onAssisted, best, bestLines, onPlayLine, onPeek, active, history, variations, side, covered, names, onPlay, onGrow, onOpen }: Props) {
  const [cache, setCache] = useState(load)
  const latest = useRef(cache)
  const stop = useRef(false)
  const [token] = useState(readToken)
  // Bez prijave rejting dolazi iz ugrađenog uzorka; prazno znači partije majstora.
  const [band, setBand] = useState(() => readBand(localStorage))
  const own = token ? '' : band
  const [ownStats, setOwnStats] = useState<Own>({})
  const ownNow = useRef(ownStats)
  const [filter, setFilter] = useState(() => readFilter(localStorage.getItem('linija:filter')))
  const [problem, setProblem] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const local = !window.claude
  const fen = at(history)
  const family = history.reduce((name, _, i) => openings[epd(at(history.slice(0, i + 1)))]?.split(':')[0] ?? name, '')
  const source: Filter | null = token ? filter : null
  const statsFor = (path: string[]) => { const found = ownStats[ownKey(own, path)]; return own ? found === null ? none : found : cache[statsKey(source, at(path))] }
  const [goal, setGoal] = useState(() => readGoal(localStorage))
  // Izračun ne ovisi o trenutnoj poziciji, pa listanje poteza ne čeka na njega.
  const report = useMemo(() => analyseCoverage(variations, side, (path) => own ? ownStats[ownKey(own, path)] ?? (ownStats[ownKey(own, path)] === null ? none : undefined) : cache[statsKey(token ? filter : null, at(path))], goal), [variations, side, cache, token, filter, goal, own, ownStats])
  const masters = cache[statsKey(null, fen)]
  const mineNow = own ? ownStats[ownKey(own, history)] : undefined
  // Pozicija koje nema u uzorku pokazuje majstore, i to piše uz rezultate.
  const absentHere = own !== '' && mineNow === null
  const stats = own && !absentHere ? mineNow ?? undefined : cache[statsKey(source, fen)]
  // Majstori i tvoj rejting dolaze sami, jedan za drugim; nakon greške čeka da korisnik nešto promijeni.
  const wanted = !masters ? 'masters' : token && !stats ? 'peers' : ''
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

  async function loadOwn(paths: string[][]) {
    const fresh = paths.filter((path) => !(ownKey(own, path) in ownNow.current))
    if (!fresh.length) return
    const found = await Promise.all(fresh.map(async (path) => [ownKey(own, path), await localStats(at(path), own)] as const))
    ownNow.current = { ...ownNow.current, ...Object.fromEntries(found) }
    setOwnStats(ownNow.current)
  }

  function changeBand(next: string) {
    setBand(next)
    setProblem('')
    try { localStorage.setItem(bandKey, next) } catch { /* izbor vrijedi do osvježavanja */ }
  }

  function changeFilter(change: Partial<Filter>) {
    const next = readFilter(JSON.stringify({ ...filter, ...change }))
    setFilter(next)
    setProblem('')
    try { localStorage.setItem('linija:filter', JSON.stringify(next)) } catch { /* izbor vrijedi do osvježavanja */ }
  }

  function store(next: Cache) {
    latest.current = next
    setCache(next)
    try { localStorage.setItem('linija:stats', JSON.stringify(next)) } catch { setStatus('There is no room left to save statistics.') }
  }

  /** Jedna pozicija, s razmakom koji Lichess podnosi. */
  async function loadPath(path: string[]) {
    if (own) return loadOwn([path])
    const f = at(path)
    const found = await fetchStats(f, source, token.trim())
    store({ ...latest.current, [statsKey(source, f)]: found })
    await new Promise((r) => setTimeout(r, 500))
  }

  // Za tri najčešća izbora dohvaća i odgovore protivnika, da procjena novih poteza ima podlogu.
  const resultSource = token ? `Lichess games, ${filterText(filter).replace(/^Rating/, 'rating')}` : own && !absentHere ? sampleText(own) : `master games${absentHere ? `, because the sample has no games here at ${bandText(own)}` : ''}`
  const mine = (history.length % 2 === 0) === (side === 'w')
  const lookahead = assisted && mine && !covered.length ? (stats?.moves ?? []).slice(0, 3).map((m) => m.san) : []
  const absent = lookahead.find((san) => !statsFor([...history, san]))
  // Učestalost protivnikova poteza traži statistiku svih njegovih ranijih odluka u liniji.
  const earlier = mine || !assisted ? undefined : history.map((_, i) => history.slice(0, i)).find((path) => (path.length % 2 === 0) !== (side === 'w') && !statsFor(path))
  const absentPath = absent ? [...history, absent].join(' ') : earlier?.join(' ')
  useEffect(() => {
    if (own || !active || !local || wanted || problem || busy || absentPath === undefined) return
    let alive = true
    const f = at(absentPath.split(' ').filter(Boolean))
    const timer = setTimeout(() => {
      fetchStats(f, token ? filter : null, token.trim()).then(
        (found) => store({ ...latest.current, [statsKey(token ? filter : null, f)]: found }),
        (error) => { if (alive) setProblem(error.message) })
    }, 600)
    return () => { alive = false; clearTimeout(timer) }
  }, [own, active, local, wanted, problem, busy, absentPath, filter, token])
  // Ugrađeni podaci dolaze odmah: pozicija, put do nje i tri najčešća izbora; za pokrivenost sve što joj treba.
  const need = !own ? '' : JSON.stringify([
    ...(active ? [history, ...history.map((_, i) => history.slice(0, i)), ...lookahead.map((san) => [...history, san])] : []),
    ...(counting ? report.missing : []),
  ].filter((path) => !(ownKey(own, path) in ownStats)))
  useEffect(() => {
    if (!need || need === '[]' || problem) return
    let alive = true
    loadOwn(JSON.parse(need)).catch((error) => { if (alive) setProblem(error.message) })
    return () => { alive = false }
  }, [need, problem]) // eslint-disable-line react-hooks/exhaustive-deps
  const reach = reachOf(history, side, statsFor)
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
        setStatus(`Downloading position ${count}, ${missing.length - 1} more known.`)
        const f = at(missing[0])
        const found = await fetchStats(f, source, token.trim())
        store({ ...latest.current, [statsKey(source, f)]: found })
        // Lichess ograničava broj zahtjeva po računu.
        if (missing.length > 1) await new Promise((r) => setTimeout(r, 1500))
      }
      setStatus(stop.current ? 'Stopped. What was downloaded is saved.' : 'Statistics are complete.')
    } catch (error) {
      setStatus(error instanceof Error ? `${error.message} What was downloaded is saved, so you can continue.` : 'The download failed.')
    }
    setBusy(false)
  }
  useEffect(() => () => { stop.current = true }, [])

  return (
    <>
    <div data-pane="moves" className="explore">
      <div className="assist" role="group" aria-label="Help while building">
        <button type="button" aria-pressed={assisted} onClick={() => onAssisted(true)}>Assisted</button><button type="button" aria-pressed={!assisted} onClick={() => onAssisted(false)}>Unassisted</button>
        <small>{assisted ? 'Chesserie suggests moves and explains them' : 'Only data, you choose the moves'}</small>
      </div>
      <div className="ratings" role="group" aria-label="Show what players of this rating play">
        {!token && <button type="button" aria-pressed={!own} onClick={() => changeBand('')}>Masters</button>}
        {allRatings.map((x) => <button type="button" key={x} aria-pressed={token ? filter.ratings.includes(x) : own === x} onClick={() => { if (token) changeFilter({ ratings: [x] }); else changeBand(x) }}>{ratingName(x)}</button>)}
      </div>
      {token && (
        <div className="ratings speeds" role="group" aria-label="Time control">
          {Object.entries(allSpeeds).map(([x, label]) => <button type="button" key={x} aria-pressed={filter.speeds.includes(x)} onClick={() => {
            const speeds = filter.speeds.includes(x) ? filter.speeds.filter((s) => s !== x) : [...filter.speeds, x]
            if (speeds.length) changeFilter({ speeds })
          }}>{label}</button>)}
        </div>
      )}
      {local && <div className="connect">
        <p>Results: {resultSource}</p>
        {!token && <button type="button" className="quiet" title="Free. Adds every speed and rarer positions." onClick={() => void login()}>Sign in for all games</button>}
      </div>}
      {loginProblem() && !token && <p className="filter">{loginProblem()}</p>}
      {problem ? <p className="filter">{problem} <button type="button" className="quiet" onClick={() => setProblem('')}>Try again</button>{!token && needsSignIn(problem) && <button type="button" className="quiet" onClick={() => void login()}>Sign in with Lichess</button>}{token && <button type="button" className="quiet" onClick={() => void login()}>Sign in again</button>}</p>
        : stats && !games(stats) && <p className="filter">No games at this level reached this position.</p>}
      {!assisted ? <Unassisted fen={fen} best={best} lines={bestLines} stats={stats} onPeek={onPeek} onPlay={onPlayLine} /> : <Builder onPeek={onPeek} family={family} reach={reach} fen={fen} side={side} covered={covered} band={own ? ratingName(own) : filter.ratings.length === 1 ? ratingName(filter.ratings[0]) : 'Players'} costs={costs} names={names} stats={stats} masters={masters} peers={Boolean(token) || (own !== '' && !absentHere)} active={active} onPlay={onPlay} />}
    </div>
    <div data-pane="stats">
    <Coverage on={fen} onPeek={onPeek} variations={variations} side={side} report={report} goal={goal} onOpen={onOpen}
      onGoal={(next) => { setGoal(next); try { localStorage.setItem(goalKey, String(next)) } catch { /* vrijedi do osvježavanja */ } }} />
    <details open>
      <summary>Statistics for the whole repertoire</summary>
      <p>{own ? `Lichess games, ${bandText(own)}, ${sampleMonth}. Loaded automatically.` : token ? filterText(filter) : 'Master games'}</p>
      {own ? null : local ? (
        <div className="move-toolbar">
          {busy ? <button type="button" onClick={() => { stop.current = true }}>Stop</button> : <button type="button" onClick={() => void download()}>Download for the whole repertoire</button>}
          <button type="button" onClick={() => saveFile('chesserie-statistics.json', JSON.stringify(cache))}>Export statistics</button>
        </div>
      ) : <p>This page cannot contact Lichess. Import a statistics file instead.</p>}
      <label className="file-button">Import statistics
        <input type="file" accept=".json" onChange={async (e) => {
          try {
            const data: Cache = JSON.parse((await e.target.files?.[0]?.text()) ?? '')
            if (!Object.values(data).every((s) => Array.isArray(s.moves) && Number.isFinite(games(s)))) throw new Error()
            store({ ...latest.current, ...data })
            setStatus('Statistics imported.')
          } catch { setStatus('That file is not valid.') }
        }} />
      </label>
      <p role="status">{status}</p>
    </details>
    {local && <Autofill key={side + own} variations={variations} side={side} goal={goal} fenAt={at} known={(path) => { const found = ownNow.current[ownKey(own, path)]; return own ? found === null ? none : found : latest.current[statsKey(source, at(path))] }} load={loadPath} onGrow={onGrow} />}
    </div>
    </>
  )
}
