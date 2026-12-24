import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { Chess, type Square } from 'chess.js'
import { addMove, continuations, countMoves, removeMove, hasPath } from './variations'
import {
  emptyWorkspace, readWorkspace, saveWorkspace,
  parseWorkspace, serializeWorkspace, storageKey,
  type RepertoireSide, type RepertoireWorkspace,
} from './repertoireStorage'
import Games from './Games.tsx'
import { isPuzzle, parseExtras, puzzlesKey, readExtras, streakKey, type Puzzle } from './backup'
import { analyse, stopLive, type Evaluation } from './engine'
import { startDrag, wasDropped } from './drag'
import { addLines, pickReply, starterLines } from './train'
import { statsKey } from './insights.ts'
import { readMe } from './me.ts'
import { lastKey } from './last.ts'
import { isReviewing, reviewMine, stopReview } from './review'
import { readRetries, retryKey, schedule } from './personal'
import { lessonKey } from './lesson'
import PuzzlePanel from './PuzzlePanel'
import { nextScore, readScore, scoreKey } from './puzzles'
import CalcPanel from './CalcPanel'
import { after, type Calc } from './calc.ts'
import type { Model } from './models.ts'
import GameReview from './GameReview.tsx'
import { labels, reviewOf } from './gamereview.ts'
import About from './About'
import { keepStorage } from './offline.ts'
import { backupKey } from './backup'
import Study from './Study'
import Library from './Library.tsx'
import { addStarter as addReady, repertoiresOf, selectRepertoire } from './library.ts'
import Starters from './Starters.tsx'
import type { Starter } from './starters.ts'
import { saveFile } from './download'
import Arrows from './Arrows'
import { cardsKey, dailyKey, dueCount, limitKey, limits, parseCards, quota, readCards, readDaily, readLimit, record, rescueCopy, type Cards } from './schedule'
import { levels, opponentMove } from './opponent'
import Progress from './Progress'
import { judge } from './judge'
import { fanfare, isMuted, play, playMove, toggleMuted, wrong } from './sound'
import { recordLine, type Streak } from './streak'
import Icon from './Icon'
import { Confetti, PlayerBar } from './Extras'
import Home from './Home'
import { ask } from './dialog'
import './pieces.css'
import './App.css'
import './piecesets.css'
import './linija.css'
import { login, readAccount, readToken } from './account'
import type { GameReport } from './games.ts'
import { openings } from './openings'
import { croatian } from './croatian'

const names = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
const promotions: Record<string, string> = { Dama: 'q', Top: 'r', Lovac: 'b', Skakač: 'n' }


const pieces = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
}

function loadWorkspace(): { workspace: RepertoireWorkspace; canSave: boolean } {
  try {
    return { workspace: readWorkspace(window.localStorage), canSave: true }
  } catch {
    return { workspace: emptyWorkspace(), canSave: false }
  }
}


function toSan(fen: string, pv: string[]) {
  const game = new Chess(fen)
  return pv.slice(0, 7).map((m) => game.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san).join(' ')
}

/** Odigrani potezi kao crta sa stanicama. */
function Route({ path, onOpen }: { path: string[]; onOpen?: (path: string[]) => void }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => { box.current?.scrollTo({ left: box.current.scrollWidth }) }, [path.length])
  if (!path.length) return null
  return (
    <div className="route" ref={box} aria-label="Trenutna linija">
      {path.map((san, i) => (
        <button key={i} type="button" disabled={!onOpen} aria-current={i === path.length - 1 ? 'step' : undefined} onClick={() => onOpen?.(path.slice(0, i + 1))}>{i % 2 ? '' : `${i / 2 + 1}. `}{san}</button>
      ))}
    </div>
  )
}

export default function App() {
  const [{ workspace, canSave }, setWorkspace] = useState(loadWorkspace)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'failed'>('idle')
  const [selected, setSelected] = useState<Square | null>(null)
  const [tab, setTab] = useState<'rep' | 'games' | 'puzzle' | 'model' | 'review' | 'train' | 'play' | 'home'>(() => ({ '#repertoar': 'rep', '#partije': 'games', '#puzzle': 'puzzle' } as const)[location.hash] ?? 'home')
  const [look, setLook] = useState<{ set: string; board: string; theme?: string }>(() => {
    try { return JSON.parse(localStorage.getItem('linija:look') ?? '') } catch { return { set: 'linija', board: 'gray' } }
  })
  function changeLook(next: typeof look) {
    setLook(next)
    try { localStorage.setItem('linija:look', JSON.stringify(next)) } catch { /* izgled vrijedi do osvježavanja */ }
  }
  useEffect(() => { document.documentElement.dataset.theme = look.theme ?? 'dark' }, [look.theme])
  const [still, setStill] = useState(() => Number(localStorage.getItem('linija:still')) || 0)
  const [preview, setPreview] = useState<GameReport | null>(null)
  const [wanted, setWanted] = useState('')
  const [fixing, setFixing] = useState('')
  const [checking, setChecking] = useState(false)
  const latestPuzzle = useRef<Puzzle | null>(null)
  const [review, setReview] = useState<{ report: GameReport; ply: number } | null>(null)
  const [, setReviewReady] = useState(0)
  const [tracking, setTracking] = useState('')
  const [fresh, setFresh] = useState(0)
  const [calc, setCalc] = useState<Calc | null>(null)
  if (calc && tab !== 'puzzle') setCalc(null)
  const [model, setModel] = useState<Model | null>(null)
  const shownPreview = tab === 'games' ? preview : null
  const [sub, setSub] = useState('moves')
  const [skill, setSkill] = useState(5)
  const [level, setLevel] = useState('')
  const [replyNote, setReplyNote] = useState('')
  const [daily, setDaily] = useState(() => readDaily(localStorage, new Date()))
  const [savedAt, setSavedAt] = useState(() => Number(localStorage.getItem(backupKey)) || 0)
  const [limit, setLimit] = useState(() => readLimit(localStorage))
  const [drill, setDrill] = useState<{ side: RepertoireSide; path: string[] }>({ side: 'w', path: [] })
  const [start, setStart] = useState<string[]>([])
  const [cards, setCards] = useState<Cards>(() => readCards(localStorage))
  const [openedAt] = useState(() => Date.now())
  const [failed, setFailed] = useState('')
  const [hint, setHint] = useState('')
  const [tried, setTried] = useState<{ key: string; fen: string; san: string; expected: string[] } | null>(null)
  const [session, setSession] = useState({ right: 0, wrong: 0 })
  const [puzzle, setPuzzle] = useState<Puzzle | null>(null)
  const [note, setNote] = useState('')
  const [engineOn, setEngineOn] = useState(false)
  const [evaluation, setEvaluation] = useState<Evaluation & { fen: string }>()
  const { activeSide, repertoires } = workspace
  const books = useMemo(() => ({ w: repertoiresOf(workspace, 'w'), b: repertoiresOf(workspace, 'b') }), [workspace])
  const { history, variations } = repertoires[activeSide]
  const roots = useMemo(() => [...books.w, ...books.b].map((b) => b.repertoire.variations), [books])
  const [flipped, setFlipped] = useState(false)
  const [puzzleId, setPuzzleId] = useState('')
  const [solution, setSolution] = useState('')
  const [puzzleStart, setPuzzleStart] = useState<Puzzle | null>(null)
  const [puzzleFailed, setPuzzleFailed] = useState(false)
  const [score, setScore] = useState(() => readScore(localStorage))
  const base = review && tab === 'review' ? review.report.color : model && tab === 'model' ? model.side : puzzle ? puzzle.me ?? (puzzle.fen.split(' ')[1] as RepertoireSide) : shownPreview?.color ?? activeSide
  const side: RepertoireSide = flipped ? (base === 'w' ? 'b' : 'w') : base
  const files = side === 'w' ? 'abcdefgh' : 'hgfedcba'
  const ranks = side === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8]

  const game = calc ? after(calc.fen, calc.line) : new Chess(puzzle?.fen)
  const training = tab === 'train'
  const playing = tab === 'play'
  const drillPath = drill.side === activeSide && (playing || hasPath(variations, drill.path)) ? drill.path : []
  const drillNode = playing ? {} : continuations(variations, drillPath)
  if (!puzzle && !calc) for (const san of tab === 'review' && review ? review.report.moves.slice(0, review.ply) : tab === 'model' && model ? model.moves.slice(0, model.ply) : training || playing ? drillPath : shownPreview?.path ?? history) game.move(san)
  const fen = game.fen()
  // Računanje: ploča stoji nekoliko poteza ranije, a potezi do zadatka crtaju se kao numerirane strelice.
  const trail = !calc && puzzle?.best && puzzle.trail && solution !== puzzle.fen ? puzzle.trail.slice(-still || Infinity) : []
  const view = calc ? after(calc.fen, calc.step === 'review' ? calc.line.slice(0, calc.shown) : []) : trail.length ? new Chess(trail[0].fen) : game
  const blind = trail.length > 0 || calc !== null
  const last = blind ? undefined : puzzle ? (puzzle.last ? { from: puzzle.last.slice(0, 2), to: puzzle.last.slice(2, 4), san: '' } : undefined) : game.history({ verbose: true }).at(-1)
  const reviewed = tab === 'review' && review ? reviewOf(review.report.id)?.rows[review.ply - 1] : undefined
  const best = engineOn && evaluation?.fen === fen ? evaluation : undefined
  const whiteCp = best ? (game.turn() === 'w' ? best.cp : -best.cp) : 0
  const nextMoves = Object.keys(continuations(variations, history))

  const legalMoves = selected
    ? game.moves({ square: selected, verbose: true })
    : []

  function save(next: RepertoireWorkspace) {
    try {
      saveWorkspace(window.localStorage, next)
      setSaveStatus('saved')
    } catch {
      setSaveStatus('failed')
    }
  }

  const [past, setPast] = useState<RepertoireWorkspace[]>([])
  const contents = (ws: RepertoireWorkspace) => [ws.repertoires.w.variations, ws.repertoires.b.variations, ws.others, ws.names?.w, ws.names?.b, ws.repertoires.w.chapters, ws.repertoires.b.chapters]

  function undo() {
    const before = past.at(-1)
    if (!before) return
    // Komentari napisani u međuvremenu ostaju.
    const merged = (side: RepertoireSide) => ({ ...before.repertoires[side], ...(before.names?.[side] === workspace.names?.[side] && repertoires[side].notes ? { notes: repertoires[side].notes } : {}) })
    setPast(past.slice(0, -1))
    const next = { ...before, repertoires: { w: merged('w'), b: merged('b') } }
    setWorkspace({ workspace: next, canSave })
    setSelected(null)
    setNote('Zadnja promjena repertoara je poništena.')
    if (canSave) save(next)
  }

  function updateWorkspace(next: RepertoireWorkspace) {
    // Listanje poteza i pisanje komentara nisu promjene koje se poništavaju.
    const now = contents(next)
    if (contents(workspace).some((part, i) => part !== now[i])) setPast([...past.slice(-19), workspace])
    setWorkspace({ workspace: next, canSave })
    setSelected(null)
    if (canSave) save(next)
  }

  const hasMoves = Object.keys(variations).length > 0
  useEffect(() => { if (hasMoves) void keepStorage() }, [hasMoves])

  const booksNow = useRef(books)
  useEffect(() => { booksNow.current = books }, [books])
  const lastTrack = useRef(0)

  /** Nove vlastite partije, u pozadini. Na mobitelu manje odjednom, da ne troši bateriju. */
  async function track() {
    if (window.claude || isReviewing() || !readMe(localStorage).length) return
    lastTrack.current = Date.now()
    try {
      const count = await reviewMine(booksNow.current, matchMedia('(max-width: 699px), (pointer: coarse)').matches ? 3 : 10, setTracking, () => setFresh((n) => n + 1))
      setTracking(count ? `Analizirano novih partija: ${count}.` : '')
    } catch { setTracking('Nove partije trenutačno nisu dohvaćene.') }
    setTimeout(() => { if (!isReviewing()) setTracking('') }, 8000)
  }
  const trackNow = useRef(track)
  useEffect(() => { trackNow.current = track })
  useEffect(() => {
    // Početna provjera ide jednom; promjena vidljivosti pri učitavanju ne smije je pokrenuti drugi put.
    lastTrack.current = Date.now()
    const start = setTimeout(() => void trackNow.current(), 1500)
    // Povratak na stranicu nakon odigrane partije: provjeri opet, ali ne češće od deset minuta.
    const again = () => { if (document.visibilityState === 'visible' && Date.now() - lastTrack.current > 600_000) void trackNow.current() }
    document.addEventListener('visibilitychange', again)
    return () => { clearTimeout(start); document.removeEventListener('visibilitychange', again); stopReview() }
  }, [])

  function saveCards(next: Cards) {
    setCards(next)
    try { localStorage.setItem(cardsKey, JSON.stringify(next)) } catch { /* trening radi i bez spremanja */ }
  }

  function saveDaily(next: typeof daily) {
    setDaily(next)
    try { localStorage.setItem(dailyKey, JSON.stringify(next)) } catch { /* vrijedi do osvježavanja */ }
  }

  function changeLimit(next: number) {
    setLimit(next)
    try { localStorage.setItem(limitKey, String(next)) } catch { /* vrijedi do osvježavanja */ }
  }

  function addStarter() {
    const { w, b } = repertoires
    updateWorkspace({ ...workspace, repertoires: {
      w: { ...w, variations: addLines(w.variations, starterLines.w) },
      b: { ...b, variations: addLines(b.variations, starterLines.b) },
    } })
  }

  function addReadyRepertoire(starter: Starter) {
    updateWorkspace(addReady(workspace, starter.side, starter.name, addLines({}, starter.lines)))
    setNote(`Dodan je repertoar „${starter.name}”.`)
    setTab('rep')
    setSub('moves')
  }

  function switchSide(side: RepertoireSide) {
    if (side !== activeSide) updateWorkspace({ ...workspace, activeSide: side })
  }

  function goTo(path: string[], nextVariations = variations) {
    updateWorkspace({
      ...workspace,
      repertoires: {
        ...repertoires,
        [activeSide]: { ...repertoires[activeSide], history: path, variations: nextVariations },
      },
    })
  }

  const previous = useRef<{ plies: number; from?: string; to?: string }>({ plies: 0 })
  useLayoutEffect(() => {
    const before = previous.current
    const plies = game.history().length
    previous.current = { plies, from: last?.from, to: last?.to }
    if (plies !== before.plies) playMove(last?.san ?? '')
    if (wasDropped()) return
    // Korak natrag: figura se vraća odakle je došla.
    const back = plies === before.plies - 1 && before.from && before.to
    const start = back ? before.to : last?.from
    const end = back ? before.from : last?.to
    if (!start || !end) return
    const piece = document.querySelector(`[data-square="${end}"] .pc`)
    const flip = side === 'w' ? 1 : -1
    const dx = (start.charCodeAt(0) - end.charCodeAt(0)) * flip
    const dy = (Number(end[1]) - Number(start[1])) * flip
    piece?.animate([{ transform: `translate(${dx * 104}%, ${dy * 104}%)` }, { transform: 'none' }], { duration: 180, easing: 'ease-out' })
  }, [fen]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!engineOn || training || playing || new Chess(fen).isGameOver()) return
    const show = (e: Evaluation) => setEvaluation({ ...e, fen })
    analyse(fen, 18, 3, 20, show).then(show, () => setNote('Stockfish se nije pokrenuo.'))
    return stopLive
  }, [engineOn, fen, training, playing])

  const opponentTurn = (training || playing) && game.turn() !== activeSide
  useEffect(() => {
    if (!opponentTurn) return
    if (playing) {
      if (game.isGameOver()) return
      let active = true
      opponentMove(fen, level, skill, readToken()).then(({ san, note: about }) => {
        if (!active) return
        setReplyNote(about)
        setDrill({ side: activeSide, path: [...drillPath, san] })
      }, () => setNote('Stockfish se nije pokrenuo.'))
      return () => { active = false }
    }
    const reply = pickReply(drillNode, (san) => dueCount(drillNode[san], [...drillPath, san], activeSide, cards, openedAt))
    if (!reply) return
    const timer = setTimeout(() => { setDrill({ side: activeSide, path: [...drillPath, reply] }) }, 500)
    return () => clearTimeout(timer)
  }, [opponentTurn, fen, activeSide]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!tried || !training || tried.key !== `${activeSide} ${drillPath.join(' ')}`) return
    let active = true
    const { key, san, expected } = tried
    judge(tried.fen, san, expected[0]).catch(() => ({ good: false, reply: '' })).then(({ good, reply }) => {
      if (!active) return
      setTried(null)
      if (good) void play('notify')
      else wrong()
      if (good) return setNote(`${san} je također dobar potez, ali u repertoaru je ${expected.join(' / ')}.`)
      saveCards(record(cards, activeSide, drillPath, expected, null))
      setFailed(key)
      setSession({ ...session, wrong: session.wrong + 1 })
      setNote(`Nije ${san}${reply && ` (protivnik ima ${reply})`}. Repertoar: ${expected.join(' / ')}`)
    })
    return () => { active = false }
  }, [tried, training, activeSide, drill]) // eslint-disable-line react-hooks/exhaustive-deps

  // Kad linija završi, a u tom dijelu još ima posla, kreće sljedeća.
  const finished = training && drillPath.length > start.length && !Object.keys(drillNode).length
  const allDue = dueCount(variations, [], activeSide, cards, openedAt)
  const today = quota(allDue, daily, limit)
  const remaining = training && hasPath(variations, start) ? Math.min(today, dueCount(continuations(variations, start), start, activeSide, cards, openedAt)) : 0
  useEffect(() => {
    if (!finished || !remaining) return
    const timer = setTimeout(() => { setNote(''); setDrill({ side: activeSide, path: start }) }, 1800)
    return () => clearTimeout(timer)
  }, [finished, remaining, activeSide]) // eslint-disable-line react-hooks/exhaustive-deps

  const [muted, setMuted] = useState(isMuted)
  const [reward, setReward] = useState<Streak | null>(null)
  const [marks, setMarks] = useState<{ fen: string; list: { from: string; to: string; color: string }[] }>({ fen: '', list: [] })
  const [markFrom, setMarkFrom] = useState('')
  const drawn = marks.fen === fen ? marks.list : []
  const squareAt = (target: EventTarget) => (target as HTMLElement).closest<HTMLElement>('[data-square]')?.dataset.square ?? ''

  useEffect(() => {
    if (!finished) return
    fanfare()
    const timer = setTimeout(() => setReward(recordLine()), 0)
    return () => { clearTimeout(timer) }
  }, [finished])

  useEffect(() => {
    if (playing && game.isGameOver()) void play(!game.isCheckmate() ? 'notify' : game.turn() === activeSide ? 'defeat' : 'victory', 0.3)
  }, [fen, playing]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function onFlip(event: KeyboardEvent) {
      const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement
      if (event.key === 'f' && !typing && !event.ctrlKey && !event.metaKey) setFlipped((value) => !value)
    }
    window.addEventListener('keydown', onFlip)
    return () => window.removeEventListener('keydown', onFlip)
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (tab === 'review' && review && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault()
        setReview({ ...review, ply: Math.max(0, Math.min(review.report.moves.length, review.ply + (event.key === 'ArrowRight' ? 1 : -1))) })
        return
      }
      if (tab === 'home' || tab === 'puzzle' || tab === 'model' || tab === 'review' || training || playing || puzzle || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement || document.querySelector('dialog[open]') || event.altKey) return
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
        event.preventDefault()
        undo()
        return
      }
      if (event.ctrlKey || event.metaKey) return
      if ((event.key === 'Delete' || event.key === 'Backspace') && history.length) {
        event.preventDefault()
        void deleteMove()
        return
      }
      let path: string[] | null = null
      if (event.key === 'ArrowLeft' && history.length) path = history.slice(0, -1)
      if (event.key === 'ArrowRight' && nextMoves.length) path = [...history, nextMoves[0]]
      if (event.key === 'Home' && history.length) path = []
      if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && history.length) {
        // Gore i dolje mijenjaju varijaciju na istom potezu.
        const siblings = Object.keys(continuations(variations, history.slice(0, -1)))
        const at = siblings.indexOf(history.at(-1)!) + (event.key === 'ArrowDown' ? 1 : -1)
        if (siblings[at]) path = [...history.slice(0, -1), siblings[at]]
      }
      if (!path) return
      event.preventDefault()
      goTo(path)
    }
    // Druga kartica je spremila promjene: učitaj ih da ih ova ne prepiše.
    function onStorage(event: StorageEvent) {
      if (event.key === cardsKey) setCards(readCards(localStorage))
      if (event.key !== storageKey) return
      // Druga kartica ima novije stanje, pa se starije odavde više ne vraća.
      setPast([])
      setWorkspace(loadWorkspace())
      setSelected(null)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('storage', onStorage)
    }
  })

  async function deleteMove() {
    const after = countMoves(continuations(variations, history))
    const extra = after ? ` i sve nastavke (još poteza: ${after})` : ''
    if (await ask(`Obrisati potez ${history.at(-1)}${extra}?`, ['Obriši', 'Odustani']) !== 'Obriši') return
    goTo(history.slice(0, -1), removeMove(variations, history))
  }

  async function exportBackup() {
    // Ako učitavanje nije uspjelo, izvozi izvorni zapis, a ne praznu ploču.
    const raw = (!canSave && window.localStorage.getItem(storageKey)) || serializeWorkspace(workspace)
    localStorage.setItem(backupKey, String(Date.now()))
    setSavedAt(Date.now())
    await saveFile(`linija-${new Date().toISOString().slice(0, 10)}.json`, rescueCopy(raw, { training: cards, ...readExtras(localStorage) }))
  }

  async function restoreBackup(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const next = parseWorkspace(text)
      const progress = parseCards(text)
      const { puzzles, streak, score: saved, lesson: savedLesson, analysis, retry } = parseExtras(text)
      const { w, b } = next.repertoires
      const more = next.others?.length ?? 0
      // Kopija bez popisa drugih repertoara ne smije obrisati postojeće.
      if (!next.others && workspace.others) next.others = workspace.others
      const also = [progress && 'napredak treninga', puzzles && `zadaci (${puzzles.length})`, streak && 'niz dana', saved && 'ocjena zadataka', savedLesson && 'dnevna lekcija', analysis && `analiza partija (${analysis.length})`].filter(Boolean).join(', ')
      const question = `Zamijeniti sadašnji repertoar kopijom? Bijeli: ${countMoves(w.variations)} poteza, crni: ${countMoves(b.variations)}${more ? `, još repertoara: ${more}` : ''}.${also && ` Zamjenjuje se i: ${also}.`}`
      if (await ask(question, ['Zamijeni', 'Odustani']) !== 'Zamijeni') return
      if (canSave) setPast([...past.slice(-19), workspace])
      setWorkspace({ workspace: next, canSave: true })
      setSelected(null)
      save(next)
      if (progress) setCards(progress)
      try {
        if (progress) localStorage.setItem(cardsKey, JSON.stringify(progress))
        if (puzzles) localStorage.setItem(puzzlesKey, JSON.stringify(puzzles))
        if (saved) { setScore(saved); localStorage.setItem(scoreKey, JSON.stringify(saved)) }
        if (retry) localStorage.setItem(retryKey, JSON.stringify(retry))
        if (analysis) localStorage.setItem(statsKey, JSON.stringify(analysis))
        if (savedLesson) localStorage.setItem(lessonKey, JSON.stringify(savedLesson))
        if (streak) localStorage.setItem(streakKey, JSON.stringify(streak))
      } catch { setNote('Repertoar je vraćen, ali dio ostalih podataka nije spremljen.') }
    } catch {
      await ask('Datoteka nije ispravna sigurnosna kopija. Ništa nije promijenjeno.', ['U redu'])
    } finally {
      input.value = ''
    }
  }

  function openPuzzle(next: Puzzle) {
    const ready = { ...next, me: next.fen.split(' ')[1] as RepertoireSide }
    setTab('puzzle')
    setPuzzle(ready)
    setPuzzleStart(ready)
    setPuzzleId(next.fen)
    setPuzzleFailed(false)
    setSolution('')
    setSelected(null)
    setNote(`Nađi najbolji potez za ${ready.me === 'w' ? 'bijeloga' : 'crnoga'}.`)
  }

  /** Broji se samo prvi pokušaj; ponavljanje istog puzzla ne mijenja ocjenu. */
  function scorePuzzle(solved: boolean) {
    if (!puzzle || puzzleFailed) return
    if (puzzleStart) try { localStorage.setItem(retryKey, JSON.stringify(schedule(readRetries(localStorage, isPuzzle), puzzleStart, solved, Date.now()))) } catch { /* zadatak se neće vratiti */ }
    const next = nextScore(score, solved, puzzle.rating)
    setScore(next)
    if (!solved) setPuzzleFailed(true)
    try { localStorage.setItem(scoreKey, JSON.stringify(next)) } catch { /* ocjena vrijedi do osvježavanja */ }
  }

  useEffect(() => { latestPuzzle.current = puzzle }, [puzzle])

  // U uzornoj partiji protivnikov potez dolazi sam.
  useEffect(() => {
    if (tab !== 'model' || !model || model.ply >= model.moves.length || (model.ply % 2 === 0) === (model.side === 'w')) return
    const timer = setTimeout(() => setModel({ ...model, ply: model.ply + 1 }), 700)
    return () => clearTimeout(timer)
  }, [tab, model])

  // Puzzle s više poteza: protivnik odgovara, pa je opet tvoj red.
  useEffect(() => {
    if (!puzzle || puzzle.best || !puzzle.line?.length) return
    const timer = setTimeout(() => {
      const [reply, best = '', ...line] = puzzle.line!
      const move = new Chess(puzzle.fen).move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] })
      playMove(move.san)
      setPuzzle({ ...puzzle, fen: move.after, best, line, last: move.from + move.to })
      setNote('Točno! Nastavi.')
    }, 500)
    return () => clearTimeout(timer)
  }, [puzzle])

  async function clickSquare(square: Square) {
    if (tab === 'home') setTab('rep')
    if (tab === 'games' && !puzzle) {
      setNote('Za dodavanje poteza prijeđi u karticu Repertoar.')
      return
    }
    if (calc && calc.step !== 'pick' && calc.step !== 'line') return
    if (tab === 'model' && (!model || game.turn() !== model.side)) return
    if (tab === 'review' || checking || opponentTurn || (puzzle && !puzzle.best) || (tab === 'puzzle' && !puzzle)) return
    if (square === selected) {
      setSelected(null)
      return
    }

    const candidates = legalMoves.filter((move) => move.to === square)

    if (candidates.length > 0) {
      let move = candidates[0]

      if (move.promotion) {
        const choice = await ask('U koju figuru promovirati?', Object.keys(promotions))
        const promotion = candidates.find(
          (candidate) => candidate.promotion === promotions[choice ?? ''],
        )
        if (!promotion) return
        move = promotion
      }

      if (calc) {
        setSelected(null)
        if (calc.step === 'line') return setCalc({ ...calc, line: [...calc.line, move.san] })
        const known = calc.candidates.includes(move.san)
        if (!known && calc.candidates.length === 3) return setNote('Dovoljna su tri kandidata. Klikni postojeći da ga obrišeš.')
        return setCalc({ ...calc, candidates: known ? calc.candidates.filter((san) => san !== move.san) : [...calc.candidates, move.san] })
      }
      if (model && tab === 'model') {
        setSelected(null)
        const played = model.moves[model.ply]
        if (move.san !== played) {
          wrong()
          setModel({ ...model, tries: model.tries + 1 })
          return setNote(`Nije ${move.san}. U partiji je odigrano nešto drugo, pokušaj ponovno.`)
        }
        setNote(`Točno! ${played}`)
        setModel({ ...model, ply: model.ply + 1, tries: 0, right: model.right + Number(!model.tries), total: model.total + 1 })
        return
      }
      if (puzzle) {
        // Kao na Lichessu, svaki mat vrijedi kao rješenje.
        const mate = Boolean(puzzle.rating) && new Chess(move.after).isCheckmate()
        let right = mate || move.from + move.to + (move.promotion ?? '') === puzzle.best
        setSelected(null)
        if (!right && !puzzle.rating) {
          // U vlastitim pozicijama često postoji više dobrih poteza, pa Stockfish provjerava i ostale.
          setChecking(true)
          setNote('Stockfish provjerava potez…')
          const over = new Chess(move.after).isGameOver()
          const close = over ? false : await Promise.all([analyse(puzzle.fen, 13), analyse(move.after, 13)]).then(([a, b]) => a.cp + b.cp <= 40, () => false)
          setChecking(false)
          if (latestPuzzle.current !== puzzle) return
          right = close
        }
        if (!right) {
          wrong()
          scorePuzzle(false)
          setNote('Nije to. Pokušaj ponovno.')
          return
        }
        const done = mate || !puzzle.line?.length
        playMove(move.san)
        setPuzzle({ ...puzzle, fen: move.after, best: '', line: done ? [] : puzzle.line, last: move.from + move.to })
        if (!done) return setNote('Točno!')
        fanfare()
        // Rješenje nakon pogreške ili pomoći ne broji se kao riješeno.
        scorePuzzle(true)
        if (puzzleStart?.game && puzzleStart.fen === fixing) {
          // Lekcija je odrađena, a pozicija se vraća sutra i zatim sve rjeđe.
          setFixing('')
          try {
            localStorage.setItem(lastKey, puzzleStart.game)
            localStorage.setItem(retryKey, JSON.stringify(schedule(readRetries(localStorage, isPuzzle), puzzleStart, false, Date.now())))
          } catch { /* lekcija će se ponuditi ponovno */ }
        }
        setNote(puzzle.played ? `Točno! U partiji si odigrao ${puzzle.played}.` : 'Točno! Zadatak je riješen.')
        return
      }
      if (playing) {
        setSelected(null)
        setDrill({ side: activeSide, path: [...drillPath, move.san] })
        return
      }
      if (training) {
        const expected = Object.keys(drillNode)
        const key = `${activeSide} ${drillPath.join(' ')}`
        setSelected(null)
        if (!expected.length || tried?.key === key) return
        if (!expected.includes(move.san)) {
          setTried({ key, fen, san: move.san, expected })
          setNote('Stockfish provjerava potez…')
          return
        }
        // Ispravak nakon pogreške ne broji se kao naučeno.
        if (failed !== key) {
          saveCards(record(cards, activeSide, drillPath, expected, move.san))
          saveDaily({ ...readDaily(localStorage, new Date()), done: readDaily(localStorage, new Date()).done + 1 })
          setSession({ ...session, right: session.right + 1 })
        }
        setFailed('')
        setNote('Točno!')
        setDrill({ side: activeSide, path: [...drillPath, move.san] })
        return
      }
      goTo([...history, move.san], addMove(variations, history, move.san))
      return
    }

    setSelected(game.get(square)?.color === game.turn() ? square : null)
  }

  return (
    <main className="chess-page" data-set={look.set} data-tab={tab}>
      <header className="top">
      <h1>Linija</h1>
      <nav className="tabs" aria-label="Glavni izbornik">
        <button type="button" aria-pressed={tab === 'home'} onClick={() => { setTab('home'); setPuzzle(null); setNote('') }}><Icon name="home" />Početna</button>
        <button type="button" aria-pressed={tab === 'rep' || tab === 'model'} onClick={() => { setTab('rep'); setPuzzle(null); setNote('') }}><Icon name="book" />Repertoar</button>
        <button type="button" aria-pressed={tab === 'games' || tab === 'review'} onClick={() => { setTab('games'); setPuzzle(null); setNote('') }}><Icon name="search" />Partije</button>
        <button type="button" aria-pressed={tab === 'puzzle'} onClick={() => { if (tab !== 'puzzle') { setPuzzle(null); setNote(''); setWanted('') } setTab('puzzle') }}><Icon name="puzzle" />Zadaci</button>
        <button type="button" aria-pressed={training} onClick={() => { setTab('train'); setPuzzle(null); setSelected(null); setNote(''); setStart([]); setDrill({ side: activeSide, path: [] }) }}><Icon name="target" />Trening</button>
        <button type="button" aria-pressed={playing} onClick={() => { setTab('play'); setPuzzle(null); setSelected(null); setNote(''); setDrill({ side: activeSide, path: history }) }}><Icon name="swords" />Igraj</button>
      </nav>
      {!window.claude && <button type="button" className="account" onClick={() => { if (readAccount()) setTab('games'); else void login() }}><Icon name="user" />{readAccount() || 'Poveži Lichess'}</button>}
      <details className="settings">
        <summary><Icon name="gear" />Postavke</summary>
        <div>
          <label>Figure <select value={look.set} onChange={(e) => changeLook({ ...look, set: e.target.value })}>
            <option value="linija">Linija</option><option value="chessnut">Chessnut</option><option value="merida">Merida</option><option value="classic">Klasične</option>
          </select></label>
          <label>Ploča <select value={look.board} onChange={(e) => changeLook({ ...look, board: e.target.value })}>
            <option value="gray">Siva</option><option value="green">Zelena</option><option value="blue">Plava</option><option value="brown">Smeđa</option>
          </select></label>
          <label>Tema <select value={look.theme ?? 'dark'} onChange={(e) => changeLook({ ...look, theme: e.target.value })}>
            <option value="dark">Tamna</option><option value="light">Svijetla</option><option value="auto">Kao na uređaju</option>
          </select></label>
          <ul>
            <li>U „Repertoar” klikni predloženi potez ili ga odigraj na ploči i dodan je.</li>
            <li>„Trening” vježba ono što si spremio. Pogreške se češće vraćaju.</li>
            <li>U „Partije” vidiš gdje skrećeš ti, a gdje protivnici.</li>
            <li>Tipke ← i → listaju poteze, ↑ i ↓ mijenjaju varijaciju, Backspace briše potez, a ⌘Z poništava promjenu.</li>
            <li>Povremeno izvezi sigurnosnu kopiju.</li>
          </ul>
          <About />
        </div>
      </details>
      </header>
      <div className="stage">
      <div className="board-head">
      <div className="repertoire-switch" hidden={!(tab === 'rep' || training || playing)} role="group" aria-label="Strana repertoara">
        <button type="button" aria-pressed={activeSide === 'w'} onClick={() => switchSide('w')}>
          Bijeli
        </button>
        <button type="button" aria-pressed={activeSide === 'b'} onClick={() => switchSide('b')}>
          Crni
        </button>
      </div>
      {(tab === 'rep' || training) && <Library key={activeSide} workspace={workspace} onChange={(next) => { updateWorkspace(next); setStart([]); setDrill({ side: activeSide, path: [] }) }} />}
      </div>
      {engineOn && !training && !playing && !puzzle?.best && (
        <div className="eval">
          <span style={{ width: `${50 + Math.max(-50, Math.min(50, whiteCp / 12))}%` }} />
          <b>{best ? `${Math.abs(whiteCp) >= 10000 ? 'mat' : (whiteCp / 100).toFixed(1).replace('.', ',')}, ${best.name}, dubina ${best.depth}` : 'računam…'}</b>
        </div>
      )}
      <div className="board-card">
      {(playing || tab === 'puzzle') && <PlayerBar fen={view.fen()} color={side === 'w' ? 'b' : 'w'} me={base} />}
      <div className="board" data-board={look.board} onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => { if (e.button === 2) setMarkFrom(squareAt(e.target)); else setMarks({ fen, list: [] }) }}
        onPointerUp={(e) => {
          const to = squareAt(e.target)
          if (e.button !== 2 || !markFrom || !to) return
          const same = (a: { from: string; to: string }) => a.from === markFrom && a.to === to
          setMarks({ fen, list: drawn.some(same) ? drawn.filter((a) => !same(a)) : [...drawn, { from: markFrom, to, color: '#e8862b' }] })
        }} data-feedback={note.startsWith('Nije') ? 'bad' : note.startsWith('Točno') ? 'good' : undefined} aria-label="Šahovska ploča">
        <Arrows flipped={side === 'b'} arrows={[
          ...drawn,
          ...(calc?.step === 'pick' ? calc.candidates : []).map((san) => ({ ...after(calc!.fen, []).move(san), color: '#1f66e5' })),
          ...(calc?.step === 'line' || calc?.step === 'judge' ? after(calc.fen, calc.line).history({ verbose: true }).map((m, i) => ({ from: m.from, to: m.to, color: i % 2 ? '#15191b' : '#1f66e5', label: String(i + 1) })) : []),
          ...(calc?.review && calc.shown === 0 ? [{ ...after(calc.fen, []).move(calc.review.best), color: '#1f66e5' }] : []),
          ...(calc?.review?.missed && calc.shown === calc.review.missed.ply ? [{ ...after(calc.fen, calc.line.slice(0, calc.shown)).move(calc.review.missed.expected), color: '#c5281c' }] : []),
          ...(reviewed?.best && !['best', 'great', 'brilliant', 'book'].includes(reviewed.label) ? [{ from: reviewed.best.slice(0, 2), to: reviewed.best.slice(2, 4), color: '#1f66e5' }] : []),
          ...trail.map(({ move }, i) => ({ from: move.slice(0, 2), to: move.slice(2, 4), color: (trail.length - i) % 2 ? '#15191b' : '#1f66e5', label: String(i + 1) })),
          ...(shownPreview ? [...shownPreview.expected.map((san) => ({ san, color: '#1f66e5' })), { san: shownPreview.played, color: '#c5281c' }].flatMap(({ san, color }) => game.moves({ verbose: true }).filter((m) => m.san === san).map((m) => ({ from: m.from, to: m.to, color }))) : []),
          ...(!calc && puzzle?.best && solution === puzzle.fen ? [{ from: puzzle.best.slice(0, 2), to: puzzle.best.slice(2, 4), color: '#1f66e5' }] : []),
          ...(training && hint === `${activeSide} ${drillPath.join(' ')}` ? Object.keys(drillNode) : tab === 'rep' && !puzzle ? nextMoves : []).flatMap((san) => game.moves({ verbose: true }).filter((m) => m.san === san).map((m) => ({ from: m.from, to: m.to, color: '#1f66e5' }))),
          ...(best && !training && !playing && !puzzle && best.best.length >= 4 ? [{ from: best.best.slice(0, 2), to: best.best.slice(2, 4), color: '#59636a' }] : []),
        ]} />
        {ranks.flatMap((rank, row) =>
          Array.from(files, (file, col) => {
            const square = `${file}${rank}` as Square
            const piece = view.get(square)
            const light = (row + col) % 2 === 0
            const isLegal = legalMoves.some((move) => move.to === square)

            return (
              <button
                key={square}
                type="button"
                data-square={square}
                className={`square ${light ? 'light' : 'dark'} ${last && (last.from === square || last.to === square) ? 'last' : ''} ${piece?.type === 'k' && piece.color === view.turn() && view.inCheck() ? 'check' : ''}`}
                aria-label={piece ? `${square} ${pieces[piece.color][piece.type]}` : square}
                aria-pressed={selected === square}
                onClick={() => clickSquare(square)}
              >
                {piece && (
                  <span
                    className={`pc ${names[piece.type]} ${piece.color === 'w' ? 'white' : 'black'}`}
                    data-own={(!blind && piece.color === game.turn()) || undefined}
                    onPointerDown={(event) => { if (!blind && piece.color === game.turn()) startDrag(event, () => setSelected(square)) }}
                  />
                )}
                {reviewed && last?.to === square && <span className="badge" style={{ background: labels[reviewed.label][2] }} title={labels[reviewed.label][1]}>{labels[reviewed.label][0]}</span>}
                {isLegal && !blind && <span className="move-dot" aria-hidden="true" />}
                {row === 7 && <small className="file-label">{files[col]}</small>}
                {col === 0 && <small className="rank-label">{rank}</small>}
              </button>
            )
          }),
        )}
      </div>

      {(playing || tab === 'puzzle') && <PlayerBar fen={view.fen()} color={side} me={base} />}
      <div className="board-bar">
        {tab === 'rep' && <>
          <button type="button" className="flip" aria-label="Na početak" title="Na početak" disabled={!history.length} onClick={() => goTo([])}><Icon name="first" /></button>
          <button type="button" className="flip" aria-label="Potez natrag" title="Potez natrag" disabled={!history.length} onClick={() => goTo(history.slice(0, -1))}><Icon name="back" /></button>
          <button type="button" className="flip" aria-label="Potez naprijed" title="Potez naprijed" disabled={!nextMoves.length} onClick={() => goTo([...history, nextMoves[0]])}><Icon name="next" /></button>
          <button type="button" className="flip" aria-label="Obriši potez" title="Obriši potez" disabled={!history.length} onClick={deleteMove}><Icon name="trash" /></button>
          <button type="button" className="flip" aria-label="Poništi promjenu" title="Poništi zadnju promjenu repertoara (⌘Z)" disabled={!past.length} onClick={undo}><Icon name="undo" /></button>
        </>}
        <span className="gap" />
        <button type="button" className="flip" aria-label="Računalna analiza" title="Računalna analiza" aria-pressed={engineOn} onClick={() => setEngineOn(!engineOn)}><Icon name="chip" /></button>
        <button type="button" className="flip" aria-label={muted ? 'Uključi zvuk' : 'Isključi zvuk'} onClick={() => setMuted(toggleMuted())}><Icon name={muted ? 'muted' : 'sound'} /></button>
        <button type="button" className="flip" aria-label="Okreni ploču" title="Okreni ploču (F)" onClick={() => setFlipped(!flipped)}><Icon name="flip" /></button>
      </div>
      </div>
      {finished && <Confetti key={drillPath.join(' ')} />}
      </div>
      <div className="panel">
      {tab === 'home' && (
        <Home key={fresh} books={books} onSelect={(color, book, path) => { setTab('rep'); setSub('moves'); setSelected(null); setNote(''); const next = selectRepertoire(workspace, color, book); updateWorkspace(path ? { ...next, repertoires: { ...next.repertoires, [color]: { ...next.repertoires[color], history: path } } } : next) }}
          repertoires={repertoires} cards={cards} now={openedAt} daily={daily} limit={limit} savedAt={savedAt} onBackup={() => { setTab('rep'); setSub('tools') }}
          onGames={() => setTab('games')}
          onPractice={(source) => { setPuzzle(null); setNote(''); setWanted(source); setTab('puzzle') }}
          onFix={(p) => { setWanted('own'); setFixing(p.fen); openPuzzle(p) }}
          onLesson={() => { setPuzzle(null); setNote(''); setWanted('lesson'); setTab('puzzle') }}
          onStart={addStarter}
          onTrain={(color, path) => {
            setTab('train'); setSelected(null); setNote(''); setStart(path); setDrill({ side: color, path })
            updateWorkspace({ ...workspace, activeSide: color })
          }} />
      )}
      {tracking && <div className="tracking" role="status"><span>{tracking}</span>{isReviewing() && <button type="button" className="quiet" onClick={stopReview}>Zaustavi</button>}</div>}
      {tab !== 'home' && <header className="panel-head">
        <h2>{{ puzzle: calc ? 'Potpuni izračun' : 'Zadaci', model: 'Uzorna partija', review: 'Pregled partije', games: 'Partije' }[tab as string] ?? (repertoires[activeSide].chapters?.find((c) => c.path.join(' ') === (training || playing ? drillPath : history).join(' '))?.name || !puzzle && croatian(game.history({ verbose: true }).reduce((name, m) => openings[m.after.split(' ').slice(0, 4).join(' ')] ?? name, '')) || (training ? 'Trening' : playing ? 'Igra protiv računala' : 'Početna pozicija'))}</h2>
        {tab !== 'games' && <p className="turn-line" aria-live="polite"><span className={`turn ${game.turn()}`} aria-hidden="true" />{game.turn() === 'w' ? 'Bijeli na potezu' : 'Crni na potezu'}</p>}
        {note && <p role="status" data-tone={note.startsWith('Nije') ? 'bad' : note.startsWith('Točno') ? 'good' : undefined}>{note}</p>}
      </header>}
      {(training || playing || tab === 'rep' || tab === 'model') && <Route path={tab === 'model' ? model?.moves.slice(0, model.ply) ?? [] : training || playing ? drillPath : history} onOpen={tab === 'rep' ? goTo : undefined} />}
      {engineOn && !training && !playing && !puzzle?.best && best && (
        <ol className="lines">
          {best.lines.map((line) => {
            const cp = game.turn() === 'w' ? line.cp : -line.cp
            return <li key={line.pv[0]}><b>{Math.abs(cp) >= 10000 ? 'mat' : (cp / 100).toFixed(1).replace('.', ',')}</b> {toSan(fen, line.pv)}</li>
          })}
        </ol>
      )}
      {tab === 'games' && (
        <Games
          key={fresh} onTrack={() => void track()}
          onReview={(report) => { setPreview(null); setPuzzle(null); setNote(''); setReview({ report, ply: 0 }); setTab('review') }}
          repertoires={books}
          preview={preview} onPreview={setPreview} cards={cards} onCards={saveCards}
          onPractice={(source) => { setPuzzle(null); setNote(''); setWanted(source); setTab('puzzle') }}
          onPuzzle={(p) => { setWanted(''); openPuzzle(p) }}
          onOpen={(color, path, book) => {
            setPuzzle(null)
            setNote('')
            setTab('rep')
            setSub('moves')
            const next = selectRepertoire(workspace, color, book)
            updateWorkspace({ ...next, repertoires: { ...next.repertoires, [color]: { ...next.repertoires[color], history: path } } })
          }}
        />
      )}
      {tab === 'puzzle' && calc && <CalcPanel calc={calc} onChange={(next) => { setSelected(null); setCalc(next) }} onClose={() => { setCalc(null); setSelected(null); setNote('') }} />}
      {tab === 'review' && review && (
        <GameReview key={review.report.id} report={review.report} ply={review.ply} onPly={(ply) => setReview({ ...review, ply })} onReady={() => setReviewReady((n) => n + 1)}
          onRetry={(p) => { setWanted('own'); openPuzzle(p) }} onClose={() => { setNote(''); setTab('games') }} />
      )}
      {tab === 'model' && model && (
        <section className="variation-panel" aria-label="Uzorna partija">
          <p>{model.title}</p>
          <p>{model.ply >= model.moves.length ? 'Partija je gotova.' : game.turn() === model.side ? 'Koji je potez odigran u partiji?' : 'Protivnik igra…'}</p>
          <dl className="facts">
            <div><dt>Iz prve</dt><dd>{model.right}/{model.total}</dd></div>
            <div><dt>Potez</dt><dd>{Math.floor(model.ply / 2) + 1}</dd></div>
            <div><dt>Ukupno</dt><dd>{Math.ceil(model.moves.length / 2)}</dd></div>
          </dl>
          <div className="move-toolbar">
            <button type="button" disabled={model.ply >= model.moves.length || game.turn() !== model.side} onClick={() => { setSelected(null); setNote(`U partiji je odigrano ${model.moves[model.ply]}.`); setModel({ ...model, ply: model.ply + 1, tries: 0, total: model.total + 1 }) }}>Pokaži potez</button>
            <button type="button" onClick={() => { setSelected(null); setNote(''); setModel({ ...model, ply: model.start, tries: 0, right: 0, total: 0 }) }}>Ispočetka</button>
            <button type="button" className="quiet" onClick={() => { setSelected(null); setNote(''); setTab('rep') }}>Natrag u repertoar</button>
          </div>
        </section>
      )}
      {tab === 'puzzle' && !calc && (
        <PuzzlePanel key={wanted} wanted={wanted} puzzle={puzzle}
          onCalc={() => { if (puzzle) { setSelected(null); setNote(''); setPuzzleFailed(true); setCalc({ fen: puzzle.fen, step: 'pick', candidates: [], line: [], shown: 0 }) } }} still={still} onStill={(n) => { setStill(n); setSelected(null); try { localStorage.setItem('linija:still', String(n)) } catch { /* izbor vrijedi do osvježavanja */ } }} start={puzzleId} score={score} failed={puzzleFailed} roots={roots} onPuzzle={openPuzzle}
          onSolution={() => { if (puzzle) { setSolution(puzzle.fen); scorePuzzle(false) } }}
          onRetry={() => { setPuzzle(puzzleStart); setSolution(''); setPuzzleFailed(true); setNote('Pokušaj ponovno.') }}
          onGames={() => { setPuzzle(null); setNote(''); setTab('games') }} />
      )}
      {playing && (
        <section className="variation-panel" aria-label="Igra protiv računala">
          <p>{game.isGameOver() ? (game.isCheckmate() ? 'Mat!' : 'Remi.') : opponentTurn ? 'Računalo razmišlja…' : 'Tvoj potez.'}</p>
          {replyNote && <p className="saved">{replyNote}</p>}
          <label className="field">Protivnik
            <select value={level} onChange={(e) => { setLevel(e.target.value); setReplyNote('') }}>
              <option value="">Računalo</option>
              {levels.map(([id, label, filter]) => <option key={id} value={id} disabled={Boolean(filter) && !readToken()}>{label}</option>)}
            </select>
          </label>
          {!readToken() && <p className="saved">Protivnici po rejtingu traže povezan Lichess račun.</p>}
          {!level && <label className="field">Jačina <select value={skill} onChange={(e) => setSkill(Number(e.target.value))}>
            <option value={0}>Početnik</option><option value={5}>Srednje</option><option value={12}>Jako</option><option value={20}>Najjače</option>
          </select></label>}
          <button type="button" onClick={() => { setReplyNote(''); setDrill({ side: activeSide, path: history }) }}>Ispočetka</button>
        </section>
      )}
      {training && !hasMoves && (
        <section className="variation-panel" aria-label="Trening">
          <p>Ovaj repertoar je još prazan. Dodaj gotove linije ili složi svoje, pa ih ovdje vježbaj.</p>
          <div className="move-toolbar">
            <button type="button" className="primary" onClick={addStarter}>Dodaj početne linije</button>
            <button type="button" onClick={() => { setTab('rep'); setSub('moves') }}>Složi svoje</button>
          </div>
        </section>
      )}
      {training && hasMoves && (
        <section className="variation-panel" aria-label="Trening">
          <p>{!Object.keys(drillNode).length ? remaining ? 'Linija gotova! Slijedi sljedeća…' : today ? 'Ovaj dio je ponovljen. U repertoaru još ima pozicija za danas.' : daily.skipped ? 'Današnje ponavljanje je preskočeno. Možeš vježbati i dalje.' : allDue ? 'Dnevna granica je ispunjena. Ostatak dolazi sutra.' : 'Sve je ponovljeno za danas.' : opponentTurn ? 'Protivnik igra…' : 'Odigraj potez iz svojeg repertoara.'}</p>
          <dl className="facts">
            <div><dt>Još danas</dt><dd>{today}</dd></div>
            <div><dt>Točno sada</dt><dd>{session.right}</dd></div>
            <div><dt>Pogrešno sada</dt><dd>{session.wrong}</dd></div>
          </dl>
          {reward && <p className="reward">{reward.days} {reward.days === 1 ? 'dan' : 'dana'} zaredom, odvježbanih linija: {reward.lines}</p>}
          {repertoires[activeSide].notes?.[drillPath.join(' ')] && <p>{repertoires[activeSide].notes[drillPath.join(' ')]}</p>}
          <div className="move-toolbar">
          {finished && !remaining && start.length > 0 && today > 0 && <button type="button" className="primary" onClick={() => { setNote(''); setStart([]); setDrill({ side: activeSide, path: [] }) }}>Vježbaj ostalo</button>}
          <button type="button" onClick={() => { setNote(''); setDrill({ side: activeSide, path: start }) }}>Nova linija</button>
          <button type="button" disabled={opponentTurn || !Object.keys(drillNode).length} onClick={() => {
            // Pomoć se broji kao promašaj, da se pozicija brzo vrati.
            const key = `${activeSide} ${drillPath.join(' ')}`
            saveCards(record(cards, activeSide, drillPath, Object.keys(drillNode), null))
            setFailed(key)
            setHint(key)
          }}>Pokaži potez</button>
          </div>
          <div className="move-toolbar">
            <label>Najviše dnevno <select value={limit} onChange={(e) => changeLimit(Number(e.target.value))}>{limits.map((n) => <option key={n} value={n}>{n || 'bez granice'}</option>)}</select></label>
            {allDue > 0 && <button type="button" className="quiet" onClick={() => saveDaily({ ...daily, skipped: !daily.skipped })}>{daily.skipped ? 'Ipak ponavljaj danas' : 'Preskoči danas'}</button>}
          </div>
          {allDue > today && <p className="saved">Ukupno čeka: {allDue}. Zaostatak se raspoređuje na sljedeće dane.</p>}
          <button type="button" className="quiet only-phone" onClick={() => { setTab('play'); setSelected(null); setNote(''); setDrill({ side: activeSide, path: history }) }}>Igraj protiv računala</button>
        </section>
      )}
      <section className="variation-panel" aria-label="Varijante" hidden={tab !== 'rep'} data-sub={sub}>
        <div className="subtabs">
          {[['moves', 'Potezi'], ['stats', 'Statistika'], ['lines', 'Linije'], ['tools', 'Alati']].map(([id, label]) => (
            <button type="button" key={id} aria-pressed={sub === id} onClick={() => setSub(id)}>{label}</button>
          ))}
        </div>
        <div role="status" className="saved" data-pane="moves" data-ok={(canSave && saveStatus === 'saved') || undefined}>
          {!canSave && 'Repertoar se nije mogao učitati. Novi potezi ostaju u ovoj kartici.'}
          {saveStatus === 'saved' && 'Spremljeno u ovom pregledniku.'}
          {saveStatus === 'failed' && 'Spremanje nije uspjelo. Pokušaj ponovno prije osvježavanja.'}
        </div>
        {saveStatus === 'failed' && (
          <div><button type="button" onClick={() => save(workspace)}>Pokušaj ponovno</button></div>
        )}
        <Study
          key={activeSide}
          side={activeSide}
          active={tab === 'rep' && sub === 'moves' && !puzzle}
          repertoire={repertoires[activeSide]}
          onChange={(next) => updateWorkspace({ ...workspace, repertoires: { ...repertoires, [activeSide]: next } })}
          onModel={(next) => { setSelected(null); setNote(''); setModel(next); setTab('model') }}
          onTrain={(path) => { setTab('train'); setSelected(null); setNote(''); setStart(path); setDrill({ side: activeSide, path }) }}
        />
        <div className="tool" data-pane={Object.keys(variations).length ? 'tools' : 'moves'}>
          <h3>Gotovi repertoari za {activeSide === 'w' ? 'bijelog' : 'crnog'}</h3>
          <p>Odgovori na najčešće poteze iz majstorskih partija, provjereni Stockfishom. Dodaje se kao zaseban repertoar i možeš ga mijenjati.</p>
          <Starters side={activeSide} onAdd={addReadyRepertoire} />
        </div>
        <div className="tool" data-pane="tools">
          <h3>Sigurnosna kopija</h3>
          <p>Sadrži repertoare, napredak treninga, zadatke, dnevnu lekciju i niz dana. Povremeno je spremi izvan preglednika.</p>
          <div className="move-toolbar">
          <button type="button" onClick={exportBackup}>Izvezi kopiju</button>
          <label className="file-button">
            Vrati kopiju
            <input type="file" accept=".json,application/json" onChange={restoreBackup} />
          </label>
          </div>
        </div>
      </section>
      {tab === 'rep' && sub === 'lines' && (
        <Progress repertoire={repertoires[activeSide]} side={activeSide} cards={cards} now={openedAt}
          onTrain={(path) => { setTab('train'); setPuzzle(null); setSelected(null); setNote(''); setStart(path); setDrill({ side: activeSide, path }) }} />
      )}
      </div>
    </main>
  )
}

