import { useEffect, useMemo, useRef, useState } from 'react'
import { isPuzzle, readExtras, type Puzzle } from './backup'
import { readStats } from './insights.ts'
import { isMe, readMe } from './me.ts'
import { nextPersonal, personalSources, readRetries, seenKey } from './personal'
import { buildLesson, lessonKey, readLesson, type Lesson } from './lesson'
import { croatian } from './croatian'
import { openingLines } from './lines.ts'
import { angleName, downloadPuzzles, openingAngle, themes, type Score } from './puzzles'
import type { Variations } from './variations'

// Preuzeti puzzle čekaju u redu, da Lichess ne dobiva zahtjev za svaki.
const queue: Record<string, Puzzle[]> = {}

type Props = {
  wanted: string; onCalc: () => void
  puzzle: Puzzle | null; start: string; score: Score; failed: boolean; roots: Variations[]
  still: number; onStill: (plies: number) => void
  onPuzzle: (puzzle: Puzzle) => void; onSolution: () => void; onRetry: () => void; onGames: () => void
}

/** Kad su vlastita imena poznata, tuđe partije koje si pregledavao ne ulaze u osobni niz. */
function readMine() {
  const me = readMe(localStorage)
  const all = readStats(localStorage)
  const stats = me.length ? all.filter((g) => isMe(me, g.user)) : all
  const foreign = new Set(all.filter((g) => !stats.includes(g)).map((g) => g.id))
  return { stats, own: (readExtras(localStorage).puzzles ?? []).filter((p) => !p.game || !foreign.has(p.game)) }
}

function readSeen(): string[] {
  try { const saved = JSON.parse(localStorage.getItem(seenKey) ?? '[]'); return Array.isArray(saved) ? saved : [] } catch { return [] }
}

export default function PuzzlePanel({ wanted, onCalc, puzzle, start, score, failed, roots, still, onStill, onPuzzle, onSolution, onRetry, onGames }: Props) {
  const [{ own, stats }, setMine] = useState(readMine)
  const [source, setSource] = useState(() => (wanted ? wanted : puzzle && !puzzle.rating ? 'own' : 'me'))
  const [lesson, setLesson] = useState(() => readLesson(localStorage, new Date()))
  const [status, setStatus] = useState('')
  const openings = useMemo(() => [...new Set(roots.flatMap((root) => openingLines(root).map((o) => o.name)))].filter((n) => n !== 'Ostalo'), [roots])
  const local = !window.claude
  const started = useRef(false)
  const turn = useRef(0)

  function keep(next: Lesson) {
    setLesson(next)
    try { localStorage.setItem(lessonKey, JSON.stringify(next)) } catch { /* lekcija vrijedi do osvježavanja */ }
  }

  async function next(from: string) {
    setStatus('')
    if (from === 'lesson') {
      try {
        let today = readLesson(localStorage, new Date()) ?? lesson
        if (!today || today.day !== new Date().toDateString()) {
          setStatus('Slažem današnju lekciju…')
          today = await buildLesson(own, openings.map(openingAngle), local ? (angle) => downloadPuzzles(angle, score.rating) : async () => [], new Date())
          keep(today)
          setStatus('')
        }
        const found = today.puzzles[today.done]
        if (found) onPuzzle(found)
      } catch (error) { setStatus(error instanceof Error ? error.message : 'Lekcija nije složena.') }
      return
    }
    if (from === 'me') {
      try {
        setStatus('Biram zadatak za tebe…')
        const seen: string[] = readSeen()
        // Analiza u pozadini možda je u međuvremenu dodala nove pogreške.
        const { own, stats } = readMine()
        setMine({ own, stats })
        const found = await nextPersonal(personalSources(own, stats, openings), readRetries(localStorage, isPuzzle), seen, turn.current++, async (angle) => {
          if (!local) return undefined
          if (!queue[angle]?.length) queue[angle] = await downloadPuzzles(angle, score.rating)
          return queue[angle].shift()
        }, Date.now())
        setStatus(found ? '' : 'Za osobni niz dodaj otvaranja u repertoar ili analiziraj svoje partije.')
        if (!found) return
        try { localStorage.setItem(seenKey, JSON.stringify([found.fen, ...seen.filter((f) => f !== found.fen)].slice(0, 300))) } catch { /* redoslijed vrijedi do osvježavanja */ }
        onPuzzle(found)
      } catch (error) { setStatus(error instanceof Error ? error.message : 'Zadatak nije dohvaćen.') }
      return
    }
    if (from === 'own') {
      const found = own[(own.findIndex((p) => p.fen === start) + 1) % own.length]
      if (found) onPuzzle(found)
      return
    }
    try {
      if (!queue[from]?.length) {
        setStatus('Dohvaćam zadatke…')
        queue[from] = await downloadPuzzles(from, score.rating)
      }
      const found = queue[from].shift()
      setStatus('')
      if (found) onPuzzle(found)
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Zadaci nisu dohvaćeni.')
    }
  }

  useEffect(() => {
    if (started.current || puzzle) return
    started.current = true
    if (local || wanted === 'lesson' || !wanted || wanted === 'own') void Promise.resolve().then(() => next(wanted || 'me'))
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const over = puzzle && !puzzle.best && !puzzle.line?.length
  // Zadatak je odrađen kad je riješen, i iz drugog pokušaja.
  const finished = source === 'lesson' && Boolean(over) && lesson?.puzzles[lesson.done]?.fen === start
  useEffect(() => {
    if (finished && lesson) void Promise.resolve().then(() => keep({ ...lesson, done: lesson.done + 1 }))
  }, [finished, lesson])
  const complete = source === 'lesson' && lesson !== null && lesson.done >= lesson.puzzles.length
  return (
    <section className="variation-panel" aria-label="Zadaci">
      <div className="move-toolbar">
        <button type="button" className={over ? 'primary' : undefined} onClick={() => next(source)} disabled={(source === 'own' && !own.length) || complete}>Sljedeći zadatak</button>
        <button type="button" disabled={!puzzle?.best} onClick={onSolution}>Pokaži rješenje</button>
        {puzzle?.best && <button type="button" onClick={onCalc}>Potpuni izračun</button>}
        {puzzle && (failed || over) && <button type="button" onClick={onRetry}>Ponovi</button>}
      </div>
      <p role="status">{status}</p>
      {puzzle && (puzzle.why || !puzzle.rating) && <p className="why"><b>Zašto ovaj zadatak.</b> {puzzle.why ?? `Iz tvoje partije${over ? `: odigrao si ${puzzle.played}` : ''}.`}</p>}
      {source === 'me' && !stats.length && <div className="notice"><p>Niz sada bira zadatke iz tvojih otvaranja. Analiziraj partije pa će ubaciti i tvoje pogreške i slabe teme.</p><button type="button" onClick={onGames}>Analiziraj partije</button></div>}
      {source === 'lesson' && lesson && <div className="coverage"><span><b>{complete ? 'Današnja lekcija je gotova' : 'Dnevna lekcija'}</b><span>{lesson.done} od {lesson.puzzles.length}</span></span><span className="meter"><i style={{ width: `${(100 * lesson.done) / lesson.puzzles.length}%` }} /></span></div>}
      <label className="field">Što vježbaš
        <select value={source} onChange={(e) => { setSource(e.target.value); void next(e.target.value) }}>
          {wanted && !['me', 'lesson', 'own', ...openings.map(openingAngle), ...themes.map(([id]) => id)].includes(wanted) && <option value={wanted}>{angleName(wanted)}</option>}
          <option value="me">Za tebe</option>
          <option value="lesson">Dnevna lekcija</option>
          <option value="own">Moje pogreške ({own.length})</option>
          {local && openings.length > 0 && <optgroup label="Tvoja otvaranja">{openings.map((n) => <option key={n} value={openingAngle(n)}>{croatian(n)}</option>)}</optgroup>}
          {local && <optgroup label="Zadaci s Lichessa">{themes.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</optgroup>}
        </select>
      </label>
      <label className="field">Računanje u glavi
        <select value={still} onChange={(e) => onStill(Number(e.target.value))}>
          <option value={0}>Isključeno</option><option value={2}>2 poteza unaprijed</option><option value={4}>4 poteza unaprijed</option>
        </select>
      </label>
      {still > 0 && puzzle?.best && <p>{puzzle.trail ? 'Ploča miruje. Zamisli poteze sa strelica redom, pa klikni polazno i odredišno polje svojeg poteza.' : 'Za ovaj zadatak nema prethodnih poteza, pa se ploča prikazuje normalno.'}</p>}
      {source === 'own' && !own.length && <div className="notice"><p>Ovdje dolaze pogreške iz tvojih partija.</p><button type="button" onClick={onGames}>Analiziraj partije</button></div>}
      <dl className="facts">
        <div><dt>Tvoja ocjena</dt><dd>{score.rating}</dd></div>
        <div><dt>Riješeno zaredom</dt><dd>{score.streak}</dd></div>
        <div><dt>Riješeno</dt><dd>{score.solved}/{score.solved + score.failed}</dd></div>
      </dl>
      {over && puzzle.rating && <p>Težina {puzzle.rating}{themes.some(([id]) => puzzle.themes?.includes(id)) && `. Teme: ${themes.filter(([id]) => puzzle.themes?.includes(id)).map(([, l]) => l).join(', ')}`}</p>}
    </section>
  )
}
