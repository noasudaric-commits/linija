import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties } from 'react'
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
import { justPressed, startDrag, wasDropped } from './drag'
import { glide } from './glide.ts'
import { followMotion, type Motion } from './motion.ts'
import { addLines, nextDue, pickReply } from './train'
import Guide from './Guide.tsx'
import FromGames from './FromGames.tsx'
import { levelKey, nextLesson, readLevel, starterOf, type Level } from './guide.ts'
import { statsKey } from './insights.ts'
import { readMe } from './me.ts'
import { lastKey } from './last.ts'
import { isReviewing, reviewMine, stopReview } from './review'
import { readRetries, retryKey, schedule } from './personal'
import { lessonKey } from './lesson'
import CoachPanel, { coachName } from './CoachPanel.tsx'
import Flyout from './Flyout.tsx'
import { useCoach } from './useCoach.ts'
import PuzzlePanel, { PuzzleMenu } from './PuzzlePanel'
import { isSource, modeName, type Mode } from './modes.ts'
import { nextScore, readScore, scoreKey } from './puzzles'
import { after, type Peek } from './peek.ts'
import LineMoves from './LineMoves.tsx'
import { moveText } from './lines.ts'
import Badge, { Answer } from './Badge.tsx'
import ScorePill from './ScorePill.tsx'
import { showScore } from './score.ts'
import type { Model } from './models.ts'
import GameReview from './GameReview.tsx'
import { labels, reviewOf } from './gamereview.ts'
import About from './About'
import { keepStorage } from './offline.ts'
import { backupKey } from './backup'
import Study from './Study'
import Library, { RepertoireBar } from './Library.tsx'
import { addRepertoire, addStarter as addReady, repertoiresOf, selectRepertoire } from './library.ts'
import Starters from './Starters.tsx'
import type { Starter } from './starters.ts'
import { saveFile } from './download'
import Arrows from './Arrows'
import { cardOf, cardsKey, dailyKey, dueCount, limitKey, limits, parseCards, progress as progressOf, quota, readCards, readDaily, readLimit, record, rescueCopy, type Cards } from './schedule'
import { botKey, botMove, bots, readBot } from './opponent.ts'
import { branchesOf, nextIn } from './branches.ts'
import { findSlip, openingStops, punishes, type Slip } from './slips.ts'
import MoveText from './MoveText.tsx'
import Progress from './Progress'
import { judge } from './judge'
import { fanfare, gameOver, isMuted, notify, playMove, toggleMuted, wrong } from './sound'
import { recordLine, type Streak } from './streak'
import Icon from './Icon'
import { Confetti, PlayerBar } from './Extras'
import Home from './Home'
import FreeBoard from './FreeBoard.tsx'
import { erase, freeKey, newFree, place, readFree, shift, type Free, type Setup } from './free.ts'
import { ask, askPromotion } from './dialog'
import './pieces.css'
import './App.css'
import './piecesets.css'
import './linija.css'
import './orah.css'
import Logo from './Logo.tsx'
import { readToken } from './account'
import type { GameReport } from './games.ts'
import { openings } from './openings'

const slipsKey = 'linija:slips'
const assistKey = 'linija:assist'
const names = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }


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
  return pv.slice(0, 10).map((m) => game.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] }).san)
}

export default function App() {
  const [{ workspace, canSave }, setWorkspace] = useState(loadWorkspace)
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'failed'>('idle')
  const [selected, setSelected] = useState<Square | null>(null)
  const [tab, setTab] = useState<'rep' | 'games' | 'puzzle' | 'model' | 'review' | 'train' | 'play' | 'coach' | 'board' | 'home'>(() => ({ '#repertoire': 'rep', '#games': 'games', '#puzzles': 'puzzle', '#training': 'train', '#play': 'play', '#coach': 'coach', '#board': 'board', '#repertoar': 'rep', '#partije': 'games', '#puzzle': 'puzzle' } as const)[location.hash] ?? 'home')
  const [look, setLook] = useState<{ set: string; board: string; theme?: string; motion?: Motion; v?: number }>(() => {
    const fresh = { set: 'classic', board: 'walnut' }
    try {
      const saved = JSON.parse(localStorage.getItem('linija:look') ?? '')
      // Tko ima još stari zadani izgled, dobiva novi; vlastiti izbor ostaje.
      return saved.set === 'linija' && saved.board === 'gray' && !saved.v ? { ...saved, ...fresh } : saved
    } catch { return fresh }
  })
  function changeLook(next: typeof look) {
    setLook({ ...next, v: 2 })
    try { localStorage.setItem('linija:look', JSON.stringify({ ...next, v: 2 })) } catch { /* izgled vrijedi do osvježavanja */ }
  }
  useEffect(() => { document.documentElement.dataset.theme = look.theme ?? 'dark' }, [look.theme])
  useLayoutEffect(() => followMotion(look.motion ?? 'auto'), [look.motion])
  const [still, setStill] = useState(() => Number(localStorage.getItem('linija:still')) || 0)
  const [preview, setPreview] = useState<GameReport | null>(null)
  const [wanted, setWanted] = useState('')
  const [mode, setMode] = useState<Mode>('classic')
  const [round, setRound] = useState(0)
  const [fixing, setFixing] = useState('')
  const [checking, setChecking] = useState(false)
  const latestPuzzle = useRef<Puzzle | null>(null)
  const [review, setReview] = useState<{ report: GameReport; ply: number; /** Linija koju isprobavaš iz partije. */ extra?: string[] } | null>(null)
  const [, setReviewReady] = useState(0)
  const [tracking, setTracking] = useState('')
  const [fresh, setFresh] = useState(0)
  const [peek, setPeek] = useState<Peek | null>(null)
  const [missed, setMissed] = useState<{ fen: string; san: string; to: string } | null>(null)
  useEffect(() => {
    if (!missed) return
    const timer = setTimeout(() => setMissed(null), 900)
    return () => clearTimeout(timer)
  }, [missed])
  const [model, setModel] = useState<Model | null>(null)
  const shownPreview = tab === 'games' ? preview : null
  const [sub, setSub] = useState('moves')
  /** Naziv nove linije dok još nema nijednog svog poteza. */
  const [draft, setDraft] = useState<string | null>(null)
  const [assisted, setAssisted] = useState(() => localStorage.getItem(assistKey) !== '0')
  /** Otvoren repertoar u kartici Repertoire i odabran repertoar u kartici Training. */
  const [repOpen, setRepOpen] = useState(false)
  const [trainOpen, setTrainOpen] = useState(false)
  /** Na popisu repertoara: vođeni izbor otvaranja ili gradnja iz vlastitih partija. */
  const [making, setMaking] = useState<'guide' | 'games' | null>(null)
  const [added, setAdded] = useState('')
  const [tip, setTip] = useState<string[]>([])
  const [bot, setBot] = useState(() => readBot(localStorage))
  const [slips, setSlips] = useState(() => localStorage.getItem(slipsKey) !== '0')
  const [slip, setSlip] = useState<Slip | null>(null)
  const [punished, setPunished] = useState(false)
  const slipped = useRef(false)
  const [free, setFree] = useState(() => readFree(localStorage))
  const [setup, setSetup] = useState<Setup | null>(null)
  const [me, setMe] = useState(() => readMe(localStorage))
  const [daily, setDaily] = useState(() => readDaily(localStorage, new Date()))
  const [savedAt, setSavedAt] = useState(() => Number(localStorage.getItem(backupKey)) || 0)
  const [limit, setLimit] = useState(() => readLimit(localStorage))
  const [drill, setDrill] = useState<{ side: RepertoireSide; path: string[]; /** Vježba se samo ova linija. */ only?: string[]; /** Dnevni pregled: nakon jedne boje slijedi druga. */ all?: boolean }>({ side: 'w', path: [] })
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
  const filled = useMemo(() => [...books.w, ...books.b].filter((b) => Object.keys(b.repertoire.variations).length), [books])
  const [flipped, setFlipped] = useState(false)
  const coaching = tab === 'coach'
  const coach = useCoach(coaching)
  const [puzzleId, setPuzzleId] = useState('')
  const [solution, setSolution] = useState('')
  const [puzzleStart, setPuzzleStart] = useState<Puzzle | null>(null)
  const [puzzleFailed, setPuzzleFailed] = useState(false)
  const [score, setScore] = useState(() => readScore(localStorage))
  /** Promjena ocjene na otvorenom zadatku; zadaci bez težine je nemaju. */
  const [gain, setGain] = useState<number | null>(null)
  // Početni zaslon pokazuje prvu poziciju koja čeka, u boji s više posla.
  const dueNow = (color: RepertoireSide) => dueCount(repertoires[color].variations, [], color, cards, openedAt)
  const homeSide: RepertoireSide = dueNow('b') > dueNow('w') ? 'b' : 'w'
  const reviewLeft = quota(dueNow('w') + dueNow('b'), daily, limit)
  const homePath = tab === 'home' && reviewLeft ? nextDue(repertoires[homeSide].variations, homeSide, cards, openedAt) : null
  const base = tab === 'home' ? (homePath ? homeSide : 'w') : review && tab === 'review' ? review.report.color : model && tab === 'model' ? model.side : tab === 'board' ? 'w' : coaching ? coach.side : puzzle ? puzzle.me ?? (puzzle.fen.split(' ')[1] as RepertoireSide) : shownPreview?.color ?? activeSide
  const side: RepertoireSide = flipped ? (base === 'w' ? 'b' : 'w') : base
  const files = side === 'w' ? 'abcdefgh' : 'hgfedcba'
  const ranks = side === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8]

  const freeing = tab === 'board'
  const placing = freeing ? setup : null
  const game = placing ? new Chess(placing.fen, { skipValidation: true }) : new Chess(freeing ? free.fen : puzzle?.fen)
  const training = tab === 'train' && trainOpen
  const choosing = tab === 'train' && !trainOpen
  const editing = tab === 'rep' && repOpen
  const playing = tab === 'play'
  const drillPath = drill.side === activeSide && (playing || hasPath(variations, drill.path)) ? drill.path : []
  const drillNode = playing ? {} : continuations(variations, drillPath)
  if (!puzzle && !placing) for (const san of freeing ? free.path.slice(0, free.at) : tab === 'review' && review ? [...review.report.moves.slice(0, review.ply), ...review.extra ?? []] : tab === 'model' && model ? model.moves.slice(0, model.ply) : coaching ? coach.path : training || playing ? drillPath : homePath ?? shownPreview?.path ?? (editing ? history : [])) game.move(san)
  if (training && slip) game.move(slip.san)
  // U gotovom otvaranju potez koji još nikad nisi vidio prvo se pokaže, a pita se tek u sljedećem krugu.
  const bookName = books[activeSide][0].name
  /** Protivnik griješi samo ondje gdje je otvaranje ovog repertoara već na ploči. */
  const slipStops = useMemo(() => new Set(training ? openingStops(variations, activeSide, bookName).stops.filter((p) => Object.keys(continuations(variations, p)).length).map((p) => p.join(' ')) : []), [training, variations, activeSide, bookName])
  const starter = training ? starterOf(activeSide, books[activeSide][0].name) : undefined
  const lessonNow = starter ? progressOf(variations, [], activeSide, cards, openedAt) : undefined
  const teach = starter && !slip && game.turn() === activeSide && Object.keys(drillNode).length > 0 && !cardOf(cards, activeSide, drillPath, Object.keys(drillNode)) ? Object.keys(drillNode).join(' / ') : ''
  const more = starter && lessonNow!.learned === lessonNow!.total ? nextLesson(variations, starter, readLevel(localStorage)) : undefined
  const fen = game.fen()
  // Računanje: ploča stoji nekoliko poteza ranije, a potezi do zadatka crtaju se kao numerirane strelice.
  const trail = puzzle?.best && puzzle.trail && solution !== puzzle.fen ? puzzle.trail.slice(-still || Infinity) : []
  // Pregled vrijedi samo za poziciju na kojoj je otvoren; čim se ona promijeni, nestaje.
  if (peek && peek.on !== fen) setPeek(null)
  /** Pogrešan potez u zadatku kratko stoji na ploči s oznakom X, a zatim se figura vrati. */
  const missing = missed && tab === 'puzzle' && missed.fen === fen ? missed : undefined
  const peeking = missing ? after(fen, [missing.san]) : peek && peek.on === fen ? after(peek.from, peek.line) : undefined
  const view = peeking ?? (trail.length ? new Chess(trail[0].fen) : game)
  const blind = trail.length > 0 || peeking !== undefined
  const last = peeking ? peeking.history({ verbose: true }).at(-1) : blind ? undefined : puzzle ? (puzzle.last ? { from: puzzle.last.slice(0, 2), to: puzzle.last.slice(2, 4), san: '' } : undefined) : game.history({ verbose: true }).at(-1)
  const reviewed = tab === 'review' && review && !review.extra?.length && !peeking ? reviewOf(review.report.id)?.rows[review.ply - 1] : undefined
  /** Polje točnog poteza u zadatku, dok protivnik ne odgovori ili dok ne otvoriš sljedeći. */
  const solved = tab === 'puzzle' && puzzle && !puzzle.best && !peeking ? puzzle.last?.slice(2, 4) : missing?.to
  const rival = coaching ? `${coachName} (about ${coach.game?.rating ?? coach.settings.rating})` : undefined
  /** Izrada bez pomoći prikazuje pet najboljih linija, i kad je analiza ispod ploče isključena. */
  const alone = editing && !assisted && sub === 'moves'
  const five = alone && evaluation?.fen === fen ? evaluation : undefined
  const helping = coaching && !coach.setup && coach.settings.engine
  const showEngine = coaching ? helping : engineOn
  const best = showEngine && !placing && evaluation?.fen === fen ? evaluation : undefined
  const whiteCp = best ? (game.turn() === 'w' ? best.cp : -best.cp) : 0
  const nextMoves = Object.keys(continuations(variations, history))
  // Nakon koraka natrag „Next” vraća istu granu, a ne uvijek prvu.
  const line = tip.length >= history.length && history.every((san, i) => tip[i] === san) && hasPath(variations, tip) ? tip : history
  const nextMove = line[history.length] ?? nextMoves[0]

  const opponentTurn = (training || playing) && game.turn() !== activeSide
  /** Ploča samo prikazuje poziciju: figure se ne dižu i klik ne radi ništa. */
  const locked = tab === 'home' || tab === 'games' || choosing || (tab === 'rep' && !repOpen) || checking || punished || opponentTurn || (coaching && (coach.setup || !coach.myTurn))
    || (tab === 'model' && (!model || game.turn() !== model.side))
    || (puzzle ? !puzzle.best : tab === 'puzzle')

  const legalMoves = selected && !placing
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
    const merged = (side: RepertoireSide) => ({ ...before.repertoires[side], ...(before.names?.[side] === workspace.names?.[side] && repertoires[side].notes ? { notes: repertoires[side].notes } : {}), ...(before.names?.[side] === workspace.names?.[side] && repertoires[side].marks ? { marks: repertoires[side].marks } : {}) })
    setPast(past.slice(0, -1))
    const next = { ...before, repertoires: { w: merged('w'), b: merged('b') } }
    setWorkspace({ workspace: next, canSave })
    setSelected(null)
    setNote('The last change to your repertoire was undone.')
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
      setTracking(count ? `New games analysed: ${count}.` : '')
    } catch { setTracking('New games could not be loaded right now.') }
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

  function addReadyRepertoire(starter: Starter) {
    updateWorkspace(addReady(workspace, starter.side, starter.name, addLines({}, starter.lines)))
    openRepertoire()
  }

  /** Mala prva lekcija: samo nekoliko poteza odabranog otvaranja, odmah na ploči. */
  function startLesson(starter: Starter, level: Level) {
    try { localStorage.setItem(levelKey, level) } catch { /* razina vrijedi za ovu lekciju */ }
    updateWorkspace(addReady(workspace, starter.side, starter.name, nextLesson({}, starter, level).variations))
    setMaking(null)
    startTraining(starter.side, [])
  }

  function openRepertoire() {
    setTab('rep'); setRepOpen(true); setMaking(null); setSub('moves'); setPuzzle(null); setSelected(null); setNote(''); setAdded(''); setTip([]); setDraft(null)
  }

  /** Dnevni pregled kreće s pozicije koja se vidi na početnom zaslonu. */
  function startReview() {
    startTraining(homeSide, [], undefined, { at: homePath ?? [], all: true })
    updateWorkspace({ ...workspace, activeSide: homeSide })
  }

  function startTraining(side: RepertoireSide, path: string[], only?: string[], session?: { at: string[]; all: boolean }) {
    setTab('train'); setTrainOpen(true); setPuzzle(null); setSelected(null); setNote(''); setSlip(null)
    slipped.current = false
    setStart(path)
    setDrill({ side, path: session?.at ?? path, only, all: session?.all })
  }

  function newGame(side: RepertoireSide, path: string[] = []) {
    setSelected(null); setNote('')
    if (side !== activeSide) switchSide(side)
    setDrill({ side, path })
  }

  function switchSide(side: RepertoireSide) {
    if (side !== activeSide) updateWorkspace({ ...workspace, activeSide: side })
  }

  function goTo(path: string[], nextVariations = variations) {
    setAdded(nextVariations !== variations && path.length > history.length ? `${path.at(-1)} saved` : '')
    if (!path.every((san, i) => line[i] === san) || !hasPath(nextVariations, line)) setTip(path)
    else setTip(line)
    setNote('')
    // Nova linija postoji od prvog poteza koji još nije bio spremljen; tada dobiva i svoj naziv.
    const born = draft !== null && nextVariations !== variations && !hasPath(variations, path)
    if (born) setDraft(null)
    const { chapters = [] } = repertoires[activeSide]
    updateWorkspace({
      ...workspace,
      repertoires: {
        ...repertoires,
        [activeSide]: { ...repertoires[activeSide], history: path, variations: nextVariations, ...(born && draft ? { chapters: [...chapters, { name: draft, path }] } : {}) },
      },
    })
  }

  function changeFree(next: Free) {
    setFree(next)
    setSelected(null)
    try { localStorage.setItem(freeKey, JSON.stringify(next)) } catch { /* ploča vrijedi do osvježavanja */ }
  }

  const stepFree = (at: number) => { if (at >= 0 && at <= free.path.length) changeFree({ ...free, at }) }

  function openBoard() {
    setTab('board'); setPuzzle(null); setSelected(null); setNote('')
  }

  /** Otvara vrstu zadataka; `source` je tema, otvaranje ili popis unutar nje. */
  function openMode(next: Mode, source = '') {
    setMode(next); setWanted(source); setRound((n) => n + 1)
    setPuzzle(null); setSelected(null); setNote(''); setTab('puzzle')
  }
  const practise = (source: string) => openMode(isSource(source) ? 'games' : 'classic', source)

  function stepReview(by: 1 | -1) {
    if (!review) return
    const { extra = [], ply, report } = review
    if (extra.length) { if (by < 0) setReview({ ...review, extra: extra.slice(0, -1) }) }
    else setReview({ ...review, ply: Math.max(0, Math.min(report.moves.length, ply + by)) })
  }

  /** Klik na potez u Stockfishovoj liniji odigra sve do njega; u repertoaru se potezi pritom spremaju. */
  function playLine(line: string[]) {
    if (editing) {
      let path = history
      let next = variations
      for (const san of line) { next = addMove(next, path, san); path = [...path, san] }
      goTo(path, next)
    } else if (tab === 'review' && review) setReview({ ...review, extra: [...review.extra ?? [], ...line] })
    else if (freeing) changeFree({ ...free, path: [...free.path.slice(0, free.at), ...line], at: free.at + line.length })
    else {
      changeFree({ fen, path: line, at: line.length })
      openBoard()
    }
  }

  const plies = useRef(0)
  useLayoutEffect(() => {
    const now = game.history().length
    if (now !== plies.current && tab !== 'home') playMove(last?.san ?? '')
    plies.current = now
  }, [fen]) // eslint-disable-line react-hooks/exhaustive-deps

  const boardRef = useRef<HTMLDivElement>(null)
  const placement = view.fen().split(' ')[0]
  const shown = useRef(placement)
  useLayoutEffect(() => {
    if (boardRef.current && shown.current !== placement) glide(boardRef.current, shown.current, placement, side === 'b')
    shown.current = placement
  }, [placement]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!(coaching ? helping && coach.settled : engineOn || alone) || placing || training || playing || new Chess(fen).isGameOver()) return
    const show = (e: Evaluation) => setEvaluation({ ...e, fen })
    analyse(fen, 18, alone ? 5 : 3, 20, show).then(show, () => setNote('Stockfish did not start.'))
    return stopLive
  }, [engineOn, alone, fen, training, playing, coaching, helping, coach.settled, placing])

  useEffect(() => {
    if (!opponentTurn) return
    if (playing) {
      if (game.isGameOver()) return
      let active = true
      botMove(fen, bot, readToken()).then((san) => { if (active) setDrill({ side: activeSide, path: [...drillPath, san] }) }, () => { if (active) setNote('Stockfish did not start.') })
      return () => { active = false }
    }
    const reply = (drill.only && nextIn(drill.only, drillPath, variations)) ?? pickReply(drillNode, (san) => dueCount(drillNode[san], [...drillPath, san], activeSide, cards, openedAt))
    if (drillPath.length <= start.length + 1) slipped.current = false
    if (!reply) return
    let active = true
    const follow = () => { if (active) setDrill({ ...drill, side: activeSide, path: [...drillPath, reply] }) }
    // Najviše jednom po liniji protivnik umjesto spremljenog poteza pogriješi.
    if (slips && !drill.only && (!lessonNow || lessonNow.learned === lessonNow.total) && !slipped.current && slipStops.has(drillPath.join(' ')) && Math.random() < 0.5) {
      findSlip(drillPath, Object.keys(drillNode)).then((found) => {
        if (!active) return
        if (!found) return follow()
        slipped.current = true
        setPunished(false)
        setSlip(found)
        setNote(`Your opponent played ${found.san}, which is not in your repertoire. Find the best answer.`)
      }, follow)
      return () => { active = false }
    }
    const timer = setTimeout(follow, 500)
    return () => { active = false; clearTimeout(timer) }
  }, [opponentTurn, fen, activeSide, bot]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!tried || !training || tried.key !== `${activeSide} ${drillPath.join(' ')}`) return
    let active = true
    const { key, san, expected } = tried
    judge(tried.fen, san, expected[0]).catch(() => ({ good: false, reply: '' })).then(({ good, reply }) => {
      if (!active) return
      setTried(null)
      if (good) notify()
      else wrong()
      if (good) return setNote(`${san} is also a good move, but your repertoire says ${expected.join(' / ')}.`)
      saveCards(record(cards, activeSide, drillPath, expected, null))
      setFailed(key)
      setSession({ ...session, wrong: session.wrong + 1 })
      setNote(`Not ${san}${reply && ` (your opponent has ${reply})`}. Your repertoire: ${expected.join(' / ')}`)
    })
    return () => { active = false }
  }, [tried, training, activeSide, drill]) // eslint-disable-line react-hooks/exhaustive-deps

  // Kad linija završi, a u tom dijelu još ima posla, kreće sljedeća.
  // Nakon kazne protivnik povlači pogrešku i linija se nastavlja.
  useEffect(() => {
    if (!slip || !punished) return
    const timer = setTimeout(() => { setSlip(null); setPunished(false); setHint(''); setNote('Back to your line.') }, 3200)
    return () => clearTimeout(timer)
  }, [slip, punished])

  async function answerSlip(found: Slip, san: string) {
    setChecking(true)
    setNote('Stockfish is checking your move…')
    const good = await punishes(found, san).catch(() => false)
    setChecking(false)
    if (slipNow.current !== found) return
    if (!good) {
      wrong()
      setSession((now) => ({ ...now, wrong: now.wrong + 1 }))
      return setNote(`Not ${san}. There is a better way to use ${found.san}.`)
    }
    fanfare()
    setSession((now) => ({ ...now, right: now.right + 1 }))
    setNote(`Correct! ${found.san} was ${found.label === 'mistake' ? 'a mistake' : 'an inaccuracy'}, and ${san} makes use of it${san === found.bestSan ? '' : ` (Stockfish prefers ${found.bestSan})`}.`)
    setPunished(true)
  }
  const slipNow = useRef<Slip | null>(null)
  useEffect(() => { slipNow.current = slip }, [slip])

  const finished = training && drillPath.length > start.length && !Object.keys(drillNode).length
  const allDue = dueCount(variations, [], activeSide, cards, openedAt)
  const today = quota(allDue, daily, limit)
  const remaining = training && !drill.only && hasPath(variations, start) ? Math.min(today, dueCount(continuations(variations, start), start, activeSide, cards, openedAt)) : 0
  useEffect(() => {
    if (!finished || !remaining) return
    const timer = setTimeout(() => { setNote(''); setDrill({ side: activeSide, path: start, all: drill.all }) }, 1800)
    return () => clearTimeout(timer)
  }, [finished, remaining, activeSide]) // eslint-disable-line react-hooks/exhaustive-deps

  const otherSide: RepertoireSide = activeSide === 'w' ? 'b' : 'w'
  const otherLeft = training && drill.all ? quota(dueNow(otherSide), daily, limit) : 0
  const switching = finished && !remaining && otherLeft > 0
  useEffect(() => {
    if (!switching) return
    const timer = setTimeout(() => {
      startTraining(otherSide, [], undefined, { at: [], all: true })
      updateWorkspace({ ...workspace, activeSide: otherSide })
    }, 1800)
    return () => clearTimeout(timer)
  }, [switching]) // eslint-disable-line react-hooks/exhaustive-deps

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
    if ((playing || coaching) && game.isGameOver()) gameOver(!game.isCheckmate() ? 'draw' : game.turn() === base ? 'loss' : 'win')
  }, [fen, playing, coaching]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function onFlip(event: KeyboardEvent) {
      const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement
      if (event.key === 'f' && !typing && !event.ctrlKey && !event.metaKey) setFlipped((value) => !value)
    }
    window.addEventListener('keydown', onFlip)
    return () => window.removeEventListener('keydown', onFlip)
  }, [])

  // Otvorene postavke i izbornici zatvaraju se klikom bilo gdje izvan njih i tipkom Escape.
  useEffect(() => {
    const open = () => document.querySelectorAll<HTMLDetailsElement>('details.settings[open], details.menu[open], details.flyout[open]')
    const outside = (event: PointerEvent) => { for (const menu of open()) if (!menu.contains(event.target as Node)) menu.open = false }
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !document.querySelector('dialog[open]')) for (const menu of open()) menu.open = false }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', escape) }
  }, [])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (tab === 'review' && review && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
        event.preventDefault()
        stepReview(event.key === 'ArrowRight' ? 1 : -1)
        return
      }
      if (!(editing || freeing) || puzzle || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement || document.querySelector('dialog[open]') || event.altKey) return
      if (freeing) {
        const at = { ArrowLeft: free.at - 1, ArrowRight: free.at + 1, Home: 0, End: free.path.length }[event.key]
        if (at === undefined || placing || event.metaKey || event.ctrlKey) return
        event.preventDefault()
        return stepFree(at)
      }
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
      if (event.key === 'ArrowRight' && nextMove) path = [...history, nextMove]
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
    const extra = after ? ` and everything after it (${after} more)` : ''
    if (await ask(`Delete the move ${history.at(-1)}${extra}?`, ['Delete', 'Cancel']) !== 'Delete') return
    goTo(history.slice(0, -1), removeMove(variations, history))
  }

  async function exportBackup() {
    // Ako učitavanje nije uspjelo, izvozi izvorni zapis, a ne praznu ploču.
    const raw = (!canSave && window.localStorage.getItem(storageKey)) || serializeWorkspace(workspace)
    localStorage.setItem(backupKey, String(Date.now()))
    setSavedAt(Date.now())
    await saveFile(`chesserie-${new Date().toISOString().slice(0, 10)}.json`, rescueCopy(raw, { training: cards, ...readExtras(localStorage) }))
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
      const also = [progress && 'training progress', puzzles && `puzzles (${puzzles.length})`, streak && 'day streak', saved && 'puzzle rating', savedLesson && 'daily lesson', analysis && `game analysis (${analysis.length})`].filter(Boolean).join(', ')
      const question = `Replace your current repertoires with this backup? White: ${countMoves(w.variations)} moves, Black: ${countMoves(b.variations)}${more ? `, other repertoires: ${more}` : ''}.${also && ` This also replaces: ${also}.`}`
      if (await ask(question, ['Replace', 'Cancel']) !== 'Replace') return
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
      } catch { setNote('Your repertoires were restored, but some other data was not saved.') }
    } catch {
      await ask('That file is not a valid backup. Nothing was changed.', ['OK'])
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
    setGain(null)
    setSolution('')
    setSelected(null)
    setNote(`Find the best move for ${ready.me === 'w' ? 'White' : 'Black'}.`)
  }

  /** Broji se samo prvi pokušaj; ponavljanje istog puzzla ne mijenja ocjenu. */
  function scorePuzzle(solved: boolean) {
    if (!puzzle || puzzleFailed) return
    if (puzzleStart) try { localStorage.setItem(retryKey, JSON.stringify(schedule(readRetries(localStorage, isPuzzle), puzzleStart, solved, Date.now()))) } catch { /* zadatak se neće vratiti */ }
    const next = nextScore(score, solved, puzzle.rating)
    setScore(next)
    if (puzzle.rating) setGain(next.rating - score.rating)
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
      setNote('Correct! Keep going.')
    }, 750)
    return () => clearTimeout(timer)
  }, [puzzle])

  async function clickSquare(square: Square) {
    if (tab === 'rep' && !repOpen) return setNote('Open a repertoire or create one, then play moves on the board.')
    if (tab === 'home') { if (homePath) startReview(); return }
    if (locked) return
    if (placing) {
      const { fen: before, brush } = placing
      const piece = game.get(square)
      if (selected && (wasDropped() || !brush)) setSetup({ ...placing, fen: shift(before, selected, square) })
      else if (!brush) return setSelected(piece ? square : null)
      else setSetup({ ...placing, fen: brush === 'x' || (piece && piece.color + piece.type === brush) ? erase(before, square) : place(before, square, brush) })
      return setSelected(null)
    }
    if (square === selected) {
      if (justPressed(square)) return
      setSelected(null)
      return
    }

    const candidates = legalMoves.filter((move) => move.to === square)

    if (candidates.length > 0) {
      let move = candidates[0]

      if (move.promotion) {
        const choice = await askPromotion(square, move.color)
        const promotion = candidates.find(
          (candidate) => candidate.promotion === choice,
        )
        if (!promotion) return
        move = promotion
      }

      if (model && tab === 'model') {
        setSelected(null)
        const played = model.moves[model.ply]
        if (move.san !== played) {
          wrong()
          setModel({ ...model, tries: model.tries + 1 })
          return setNote(`Not ${move.san}. Something else was played in the game, try again.`)
        }
        setNote(`Correct! ${played}`)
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
          setNote('Stockfish is checking your move…')
          const over = new Chess(move.after).isGameOver()
          const close = over ? false : await Promise.all([analyse(puzzle.fen, 13), analyse(move.after, 13)]).then(([a, b]) => a.cp + b.cp <= 40, () => false)
          setChecking(false)
          if (latestPuzzle.current !== puzzle) return
          right = close
        }
        if (!right) {
          wrong()
          setMissed({ fen, san: move.san, to: move.to })
          scorePuzzle(false)
          setNote('Not that one. Try again.')
          return
        }
        const done = mate || !puzzle.line?.length
        playMove(move.san)
        setPuzzle({ ...puzzle, fen: move.after, best: '', line: done ? [] : puzzle.line, last: move.from + move.to })
        if (!done) return setNote('Correct!')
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
        setNote(puzzle.played ? `Correct! In the game you played ${puzzle.played}.` : 'Correct! Puzzle solved.')
        return
      }
      if (tab === 'review' && review) {
        // Potez iz partije samo ide dalje; svaki drugi otvara probnu liniju, a partija ostaje kakva jest.
        setSelected(null)
        if (!review.extra?.length && review.report.moves[review.ply] === move.san) return stepReview(1)
        return setReview({ ...review, extra: [...review.extra ?? [], move.san] })
      }
      if (freeing) return changeFree({ ...free, path: [...free.path.slice(0, free.at), move.san], at: free.at + 1 })
      if (coaching) { setSelected(null); return coach.play(move.san) }
      if (playing) {
        setSelected(null)
        setDrill({ ...drill, side: activeSide, path: [...drillPath, move.san] })
        return
      }
      if (training && slip) {
        setSelected(null)
        void answerSlip(slip, move.san)
        return
      }
      if (training) {
        const expected = Object.keys(drillNode)
        const key = `${activeSide} ${drillPath.join(' ')}`
        setSelected(null)
        if (!expected.length || tried?.key === key) return
        if (teach) {
          if (!expected.includes(move.san)) { wrong(); return setNote(`Not ${move.san}. Follow the arrow and play ${teach}.`) }
          // Pokazan potez još nije naučen: ostaje dospio i vraća se bez strelice.
          saveCards(record(cards, activeSide, drillPath, expected, null))
          setNote('')
          setDrill({ ...drill, side: activeSide, path: [...drillPath, move.san] })
          return
        }
        if (!expected.includes(move.san)) {
          setTried({ key, fen, san: move.san, expected })
          setNote('Stockfish is checking your move…')
          return
        }
        // Ispravak nakon pogreške ne broji se kao naučeno.
        if (failed !== key) {
          saveCards(record(cards, activeSide, drillPath, expected, move.san))
          saveDaily({ ...readDaily(localStorage, new Date()), done: readDaily(localStorage, new Date()).done + 1 })
          setSession({ ...session, right: session.right + 1 })
        }
        setFailed('')
        setNote('Correct!')
        setDrill({ ...drill, side: activeSide, path: [...drillPath, move.san] })
        return
      }
      goTo([...history, move.san], addMove(variations, history, move.san))
      return
    }

    setSelected(game.get(square)?.color === game.turn() ? square : null)
  }

  /** Na računalu stoje u traci, na mobitelu pod „More”. */
  const plays = [
    { label: 'Play computer', small: 'A game against Stockfish at your level', icon: 'swords' as const, on: playing, open: () => { setTab('play'); setPuzzle(null); newGame(activeSide) } },
    { label: 'Play coach', small: 'Learn while you play', icon: 'coach' as const, on: coaching, open: () => { setTab('coach'); setPuzzle(null); setSelected(null); setNote('') } },
  ]
  const others = [
    { label: 'Game Review', icon: 'search' as const, on: tab === 'games' || tab === 'review', open: () => { setTab('games'); setPuzzle(null); setNote('') } },
    { label: 'Board', icon: 'board' as const, on: freeing, open: openBoard },
  ]

  return (
    <main className="chess-page" data-set={look.set} data-view={tab} data-bare={(tab === 'home' && !homePath) || choosing || (tab === 'rep' && !repOpen) || (tab === 'games' && !preview) || undefined} data-compact={editing || training || coaching || tab === 'puzzle' || tab === 'review' || undefined}>
      <header className="top">
      <h1><Logo /></h1>
      <nav className="tabs" aria-label="Main menu">
        <button type="button" aria-pressed={tab === 'home'} onClick={() => { setTab('home'); setPuzzle(null); setSelected(null); setNote('') }}><Icon name="home" />Home</button>
        <button type="button" aria-pressed={tab === 'rep' || tab === 'model'} onClick={() => { setTab('rep'); setRepOpen(false); setMaking(null); setPuzzle(null); setSelected(null); setNote('') }}><Icon name="book" />Repertoire</button>
        <button type="button" aria-pressed={tab === 'train'} onClick={() => { setTab('train'); setTrainOpen(false); setPuzzle(null); setSelected(null); setSlip(null); setNote('') }}><Icon name="target" />Training</button>
        <PuzzleMenu open={tab === 'puzzle'} mode={mode} onMode={openMode} />
        <button type="button" className="wide" aria-pressed={others[0].on} onClick={others[0].open}><Icon name="search" />Game Review</button>
        <Flyout name="Play" icon="swords" className="wide" items={plays} />
        <button type="button" className="wide" aria-pressed={freeing} onClick={openBoard}><Icon name="board" />Board</button>
        <details className="flyout more">
          <summary data-on={[...others, ...plays].some((o) => o.on) || undefined}><Icon name="dots" />More</summary>
          <div>
            {[others[0], ...plays, others[1]].map((o) => <button type="button" key={o.label} aria-current={o.on || undefined} onClick={(e) => { e.currentTarget.closest('details')!.open = false; o.open() }}><Icon name={o.icon} /><span className="san"><b>{o.label}</b></span></button>)}
          </div>
        </details>
      </nav>
      {!window.claude && <button type="button" className="account" onClick={() => { setTab('games'); setPuzzle(null); setNote('') }}><Icon name="user" /><span>{me[0]?.user || 'Connect accounts'}</span></button>}
      <details className="settings">
        <summary><Icon name="gear" /><span>Settings</span></summary>
        <div>
          <label>Pieces <select value={look.set} onChange={(e) => changeLook({ ...look, set: e.target.value })}>
            <option value="linija">Chesserie</option><option value="chessnut">Chessnut</option><option value="merida">Merida</option><option value="classic">Classic</option>
          </select></label>
          <label>Board <select value={look.board} onChange={(e) => changeLook({ ...look, board: e.target.value })}>
            <option value="walnut">Walnut</option><option value="gray">Grey</option><option value="green">Green</option><option value="blue">Blue</option><option value="brown">Brown</option>
          </select></label>
          <label>Theme <select value={look.theme ?? 'dark'} onChange={(e) => changeLook({ ...look, theme: e.target.value })}>
            <option value="dark">Dark</option><option value="light">Light</option><option value="auto">Match device</option>
          </select></label>
          <label>Motion <select value={look.motion ?? 'auto'} onChange={(e) => changeLook({ ...look, motion: e.target.value as Motion })}>
            <option value="auto">Match device</option><option value="full">All animations</option><option value="off">None</option>
          </select></label>
          <p>Keyboard: ← and → step through moves, ↑ and ↓ switch variations, Backspace deletes a move, ⌘Z undoes a change, F flips the board.</p>
          <About />
        </div>
      </details>
      </header>
      <div className="stage">
      {coaching && !coach.setup && coach.settings.bar && !helping && (
        <div className="eval"><span style={{ width: `${50 + Math.max(-50, Math.min(50, (coach.white ?? 0) / 12))}%` }} /><b>{coach.white === undefined ? 'calculating…' : showScore(coach.white)}</b></div>
      )}
      {showEngine && !placing && !training && !playing && !puzzle?.best && (
        <div className="eval">
          <span style={{ width: `${50 + Math.max(-50, Math.min(50, whiteCp / 12))}%` }} />
          <b>{best ? `${showScore(whiteCp)}, ${best.name}, depth ${best.depth}` : 'calculating…'}</b>
        </div>
      )}
      <div className="board-card">
      {homePath && <p className="context"><span className={`turn ${homeSide}`} aria-hidden="true" /><b>{books[homeSide][0].name}</b><span>{homePath.length ? `after ${moveText(homePath)}` : 'from the start'}</span></p>}
      {(playing || coaching || tab === 'puzzle') && <PlayerBar fen={view.fen()} color={side === 'w' ? 'b' : 'w'} me={base} rival={rival} />}
      <div className="board" ref={boardRef} data-board={look.board} onContextMenu={(e) => e.preventDefault()}
        onPointerDown={(e) => { if (e.button === 2) setMarkFrom(squareAt(e.target)); else setMarks({ fen, list: [] }) }}
        onPointerUp={(e) => {
          const to = squareAt(e.target)
          if (e.button !== 2 || !markFrom || !to) return
          const same = (a: { from: string; to: string }) => a.from === markFrom && a.to === to
          setMarks({ fen, list: drawn.some(same) ? drawn.filter((a) => !same(a)) : [...drawn, { from: markFrom, to, color: '#e8862b' }] })
        }} data-feedback={note.startsWith('Not ') ? 'bad' : note.startsWith('Correct') ? 'good' : undefined} aria-label="Chessboard">
        <Arrows flipped={side === 'b'} arrows={peeking ? [] : [
          ...drawn,
          ...(coaching && !coach.setup ? coach.arrows : []),
          ...(reviewed?.best && !['best', 'great', 'brilliant', 'book'].includes(reviewed.label) ? [{ from: reviewed.best.slice(0, 2), to: reviewed.best.slice(2, 4), color: '#1f66e5' }] : []),
          ...trail.map(({ move }, i) => ({ from: move.slice(0, 2), to: move.slice(2, 4), color: (trail.length - i) % 2 ? '#15191b' : '#1f66e5', label: String(i + 1) })),
          ...(shownPreview ? [...shownPreview.expected.map((san) => ({ san, color: '#1f66e5' })), { san: shownPreview.played, color: '#c5281c' }].flatMap(({ san, color }) => game.moves({ verbose: true }).filter((m) => m.san === san).map((m) => ({ from: m.from, to: m.to, color }))) : []),
          ...(puzzle?.best && solution === puzzle.fen ? [{ from: puzzle.best.slice(0, 2), to: puzzle.best.slice(2, 4), color: '#1f66e5' }] : []),
          ...(training && slip ? hint === slip.fen ? [slip.bestSan] : [] : training && (teach || hint === `${activeSide} ${drillPath.join(' ')}`) ? Object.keys(drillNode) : editing && !puzzle ? nextMoves : []).flatMap((san) => game.moves({ verbose: true }).filter((m) => m.san === san).map((m) => ({ from: m.from, to: m.to, color: '#1f66e5' }))),
          ...(best && !training && !playing && !puzzle && best.best.length >= 4 ? [{ from: best.best.slice(0, 2), to: best.best.slice(2, 4), color: '#59636a' }] : []),
        ]} />
        {ranks.flatMap((rank, row) =>
          Array.from(files, (file, col) => {
            const square = `${file}${rank}` as Square
            const piece = view.get(square)
            const light = (row + col) % 2 === 0
            const movable = piece && !blind && !locked && (placing !== null || piece.color === game.turn())
            const isLegal = legalMoves.some((move) => move.to === square)

            return (
              <button
                key={square}
                type="button"
                data-square={square}
                className={`square ${light ? 'light' : 'dark'} ${last && (last.from === square || last.to === square) ? 'last' : ''} ${piece?.type === 'k' && piece.color === view.turn() && view.inCheck() ? 'check' : ''}`}
                style={reviewed && last && (last.from === square || last.to === square) ? { '--mark': labels[reviewed.label][1] } as CSSProperties : undefined}
                aria-label={piece ? `${square} ${pieces[piece.color][piece.type]}` : square}
                aria-pressed={selected === square}
                onClick={() => clickSquare(square)}
              >
                {piece && (
                  <span
                    className={`pc ${names[piece.type]} ${piece.color === 'w' ? 'white' : 'black'}`}
                    data-own={movable || undefined}
                    onPointerDown={(event) => { if (movable) startDrag(event, { press: !placing, held: selected === square, lift: () => setSelected(square), out: placing ? () => { setSetup({ ...placing, fen: erase(placing.fen, square) }); setSelected(null) } : undefined }) }}
                  />
                )}
                {reviewed && last?.to === square && <Badge key={review!.ply} label={reviewed.label} className={`${col === 7 ? 'edge' : ''} ${row === 0 ? 'top-row' : ''}`} />}
                {coaching && !coach.setup && !peeking && coach.badge?.square === square && <Badge key={coach.badge.ply} label={coach.badge.label} className={`${col === 7 ? 'edge' : ''} ${row === 0 ? 'top-row' : ''}`} />}
                {solved === square && <Answer right={!missing} key={fen + (missing?.san ?? '')} className={`${col === 7 ? 'edge' : ''} ${row === 0 ? 'top-row' : ''}`} />}
                {isLegal && !blind && <span className="move-dot" aria-hidden="true" />}
                {row === 7 && <small className="file-label">{files[col]}</small>}
                {col === 0 && <small className="rank-label">{rank}</small>}
              </button>
            )
          }),
        )}
      </div>

      {(playing || coaching || tab === 'puzzle') && <PlayerBar fen={view.fen()} color={side} me={base} rival={rival} />}
      <div className="board-bar">
        {(editing || (tab === 'review' && review)) && <>
          <button type="button" className="step" disabled={editing ? !history.length : !review!.ply && !review!.extra?.length} onClick={() => { if (editing) goTo(history.slice(0, -1)); else stepReview(-1) }}><Icon name="back" />Back</button>
          <button type="button" className="step" disabled={editing ? !nextMove : review!.ply >= review!.report.moves.length || Boolean(review!.extra?.length)} onClick={() => { if (editing) goTo([...history, nextMove]); else stepReview(1) }}>Next<Icon name="next" /></button>
        </>}
        {freeing && !placing && <>
          <button type="button" className="step" disabled={!free.at} onClick={() => stepFree(free.at - 1)}><Icon name="back" />Back</button>
          <button type="button" className="step" disabled={free.at >= free.path.length} onClick={() => stepFree(free.at + 1)}>Next<Icon name="next" /></button>
        </>}
        {editing && <>
          <button type="button" className="flip" aria-label="Delete move" title="Delete move" disabled={!history.length} onClick={deleteMove}><Icon name="trash" /></button>
          <button type="button" className="flip" aria-label="Undo change" title="Undo the last change to your repertoire (⌘Z)" disabled={!past.length} onClick={undo}><Icon name="undo" /></button>
        </>}
        <span className="gap" />
        <button type="button" className="flip" aria-label="Engine analysis" title="Engine analysis" aria-pressed={showEngine} disabled={placing !== null || (coaching && coach.setup)} onClick={() => { if (coaching) coach.change({ engine: !coach.settings.engine }); else setEngineOn(!engineOn) }}><Icon name="chip" /></button>
        <button type="button" className="flip" aria-label={muted ? 'Turn sound on' : 'Turn sound off'} onClick={() => setMuted(toggleMuted())}><Icon name={muted ? 'muted' : 'sound'} /></button>
        <button type="button" className="flip" aria-label="Flip board" title="Flip board (F)" onClick={() => setFlipped(!flipped)}><Icon name="flip" /></button>
      </div>
      </div>
      {finished && <Confetti key={drillPath.join(' ')} />}
      </div>
      <div className="panel">
      {tab === 'home' && (
        <Home key={fresh} books={books} onSelect={(color, book, path) => { openRepertoire(); const next = selectRepertoire(workspace, color, book); updateWorkspace(path ? { ...next, repertoires: { ...next.repertoires, [color]: { ...next.repertoires[color], history: path } } } : next) }}
          repertoires={repertoires} cards={cards} now={openedAt} daily={daily} limit={limit} savedAt={savedAt} onBackup={() => { setTab('rep'); setRepOpen(false) }} onBoard={openBoard} onCreate={() => { setTab('rep'); setRepOpen(false) }}
          onGames={() => setTab('games')}
          onPractice={practise}
          onFix={(p) => { setMode('games'); setWanted('own'); setFixing(p.fen); openPuzzle(p) }}
          onLesson={() => openMode('lesson')}
          guide={<Guide onStart={startLesson} onGames={(color) => { switchSide(color); setTab('rep'); setRepOpen(false); setMaking('games') }} onOwn={(color) => { switchSide(color); setTab('rep'); setRepOpen(false); setMaking(null) }} />}
          onReview={startReview}
          onPlay={plays[0].open}
          onTrain={(color, path) => {
            startTraining(color, path)
            updateWorkspace({ ...workspace, activeSide: color })
          }} />
      )}
      {tracking && <div className="tracking" role="status"><span>{tracking}</span>{isReviewing() && <button type="button" className="quiet" onClick={stopReview}>Stop</button>}</div>}
      {editing && <RepertoireBar workspace={workspace} status={!canSave ? 'Not saved: storage is unavailable' : saveStatus === 'failed' ? 'Saving failed' : added ? `✓ ${added}` : 'Moves you play are saved automatically'} onChange={updateWorkspace} onClose={() => { setRepOpen(false); setSelected(null); setNote('') }} onTrain={() => startTraining(activeSide, [])} />}
      {training && <div className="open-bar"><button type="button" className="close" onClick={() => { setTrainOpen(false); setSelected(null); setSlip(null); setNote('') }}><Icon name="back" />Change</button><span className="san"><b><span className={`turn ${activeSide}`} aria-hidden="true" />{books[activeSide][0].name}</b><small>{drill.only ? `One line: ${branchesOf(repertoires[activeSide]).find((b) => b.path.join(' ').startsWith(drill.only!.join(' ')))?.name ?? 'training'}` : 'Training'}</small></span></div>}
      {tab !== 'home' && <header className="panel-head">
        <h2>{choosing ? 'What do you want to train?' : tab === 'rep' && !repOpen && making ? making === 'guide' ? 'Choose an opening' : 'Build from my games' : tab === 'rep' && !repOpen ? 'Repertoires' : { puzzle: modeName(mode), model: 'Model game', review: 'Game Review', games: 'Game Review', ...(coaching && (coach.setup || !coach.path.length) ? { coach: 'Play coach' } : {}) }[tab as string] ?? (placing ? 'Set up a position' : !freeing && repertoires[activeSide].chapters?.find((c) => c.path.join(' ') === (training || playing ? drillPath : history).join(' '))?.name || !puzzle && game.history({ verbose: true }).reduce((name, m) => openings[m.after.split(' ').slice(0, 4).join(' ')] ?? name, '') || (training ? 'Training' : playing ? 'Play computer' : coaching ? 'Play coach' : freeing && free.fen !== newFree().fen ? 'Your position' : 'Starting position'))}</h2>
        {tab !== 'games' && !choosing && !placing && !(coaching && coach.setup) && (tab !== 'rep' || repOpen) && <p className="turn-line" aria-live="polite"><span className={`turn ${game.turn()}`} aria-hidden="true" />{game.turn() === 'w' ? 'White to move' : 'Black to move'}</p>}
        {!note && teach && <p role="status">New move: play {teach}. The arrow shows it.</p>}
        {note && <p role="status" data-tone={note.startsWith('Not ') ? 'bad' : note.startsWith('Correct') ? 'good' : undefined}>{note}</p>}
      </header>}
      {(training || playing || editing || (coaching && !coach.setup) || tab === 'model') && <MoveText path={coaching ? coach.path : tab === 'model' ? model?.moves.slice(0, model.ply) ?? [] : training || playing ? slip && training ? [...drillPath, slip.san] : drillPath : line} at={editing ? history.length : 1000} onOpen={editing ? goTo : undefined} on={fen} onPeek={setPeek} marks={editing || training ? repertoires[activeSide].marks : undefined} notes={editing ? repertoires[activeSide].notes : undefined} />}
      {showEngine && !alone && !placing && !training && !playing && !puzzle?.best && best && (
        <ol className="lines">
          {best.lines.slice(0, 3).map((line) => {
            const cp = game.turn() === 'w' ? line.cp : -line.cp
            return <li key={line.pv[0]}><ScorePill cp={cp} /><LineMoves on={fen} from={fen} line={toSan(fen, line.pv)} onPeek={setPeek} onPlay={coaching ? (moves) => { if (moves.length === 1) coach.play(moves[0]) } : playLine} /></li>
          })}
        </ol>
      )}
      {freeing && !placing && <MoveText path={free.path} at={free.at} black={free.fen.split(' ')[1] === 'b' ? 1 : 0} onOpen={(path) => stepFree(path.length)} on={fen} from={free.fen} onPeek={setPeek} />}
      {freeing && <FreeBoard game={game} setup={placing} onSetup={(next) => { setSelected(null); setSetup(next) }}
        onPlay={(from) => { setSetup(null); changeFree(newFree(from)) }}
        onNew={async () => {
          if ((free.path.length || free.fen !== newFree().fen) && await ask('Start a new game? The moves and position on this board will be lost.', ['New game', 'Cancel']) !== 'New game') return
          changeFree(newFree())
        }} />}
      {tab === 'games' && (
        <Games
          key={fresh} on={fen} onPeek={setPeek} onTrack={() => void track()} onAccounts={() => { setMe(readMe(localStorage)); setFresh((n) => n + 1) }}
          onReview={(report) => { setPreview(null); setPuzzle(null); setNote(''); setReview({ report, ply: 0 }); setTab('review') }}
          repertoires={books}
          preview={preview} onPreview={setPreview} cards={cards} onCards={saveCards}
          onPractice={practise}
          onPuzzle={(p) => { setMode('games'); setWanted('own'); openPuzzle(p) }}
          onOpen={(color, path, book) => {
            openRepertoire()
            const next = selectRepertoire(workspace, color, book)
            updateWorkspace({ ...next, repertoires: { ...next.repertoires, [color]: { ...next.repertoires[color], history: path } } })
          }}
        />
      )}
      {tab === 'review' && review && (
        <GameReview key={review.report.id} report={review.report} ply={review.ply} extra={review.extra ?? []} onPly={(ply) => setReview({ ...review, ply, extra: undefined })} fen={fen} onPeek={setPeek} onLine={(ply, extra) => setReview({ ...review, ply, extra })} onReady={() => setReviewReady((n) => n + 1)}
          onRetry={(p) => { setMode('games'); setWanted('own'); openPuzzle(p) }} onClose={() => { setNote(''); setTab('games') }} />
      )}
      {tab === 'model' && model && (
        <section className="variation-panel" aria-label="Model game">
          <p>{model.title}</p>
          <p>{model.ply >= model.moves.length ? 'The game is over.' : game.turn() === model.side ? 'Which move was played in the game?' : 'Your opponent is playing…'}</p>
          <dl className="facts">
            <div><dt>First try</dt><dd>{model.right}/{model.total}</dd></div>
            <div><dt>Move</dt><dd>{Math.floor(model.ply / 2) + 1}</dd></div>
            <div><dt>Total</dt><dd>{Math.ceil(model.moves.length / 2)}</dd></div>
          </dl>
          <div className="move-toolbar">
            <button type="button" disabled={model.ply >= model.moves.length || game.turn() !== model.side} onClick={() => { setSelected(null); setNote(`The game continued ${model.moves[model.ply]}.`); setModel({ ...model, ply: model.ply + 1, tries: 0, total: model.total + 1 }) }}>Show move</button>
            <button type="button" onClick={() => { setSelected(null); setNote(''); setModel({ ...model, ply: model.start, tries: 0, right: 0, total: 0 }) }}>Restart</button>
            <button type="button" className="quiet" onClick={() => { setSelected(null); setNote(''); setTab('rep') }}>Back to repertoire</button>
          </div>
        </section>
      )}
      {tab === 'puzzle' && (
        <PuzzlePanel key={`${mode} ${wanted} ${round}`} mode={mode} wanted={wanted} puzzle={puzzle}
          still={still} onStill={(n) => { setStill(n); setSelected(null); try { localStorage.setItem('linija:still', String(n)) } catch { /* izbor vrijedi do osvježavanja */ } }} start={puzzleId} score={score} gain={gain} failed={puzzleFailed} books={filled} onPuzzle={openPuzzle}
          onSolution={() => { if (puzzle) { setSolution(puzzle.fen); scorePuzzle(false) } }}
          onRetry={() => { setPuzzle(puzzleStart); setSolution(''); setPuzzleFailed(true); setNote('Try again.') }}
          onGames={() => { setPuzzle(null); setNote(''); setTab('games') }} />
      )}
      {coaching && <CoachPanel coach={coach} fen={fen} onPeek={setPeek} onReview={() => {
        const { side: color, path: moves } = coach
        const day = new Date().toISOString().slice(0, 10)
        const names = color === 'w' ? `You – ${coachName}` : `${coachName} – You`
        setSelected(null); setNote(''); setReview({ report: { id: `coach ${color} ${moves.join(' ')}`, title: names, color, book: 0, bookName: '', day, score: null, moves, path: [], expected: [], kind: 'end' }, ply: 0 }); setTab('review')
      }} />}
      {playing && (
        <section className="variation-panel" aria-label="Play computer">
          <p>{game.isGameOver() ? (game.isCheckmate() ? game.turn() === activeSide ? 'Checkmate. The computer won.' : 'Checkmate. You won!' : 'Draw.') : opponentTurn ? 'The computer is thinking…' : 'Your move.'}</p>
          <h3>Strength</h3>
          <div className="ratings bots" role="group" aria-label="Strength">
            {bots.map((n) => <button type="button" key={n} aria-pressed={bot === n} onClick={() => { setBot(n); try { localStorage.setItem(botKey, String(n)) } catch { /* vrijedi do osvježavanja */ } }}>{n}</button>)}
          </div>
          <h3>New game</h3>
          <div className="move-toolbar">
            <button type="button" className={activeSide === 'w' ? 'primary' : undefined} onClick={() => newGame('w')}>Play White</button>
            <button type="button" className={activeSide === 'b' ? 'primary' : undefined} onClick={() => newGame('b')}>Play Black</button>
            {history.length > 0 && <button type="button" onClick={() => newGame(activeSide, history)}>From my repertoire position</button>}
          </div>
          <button type="button" disabled={opponentTurn || drillPath.length < 2} onClick={() => { setSelected(null); setDrill({ side: activeSide, path: drillPath.slice(0, -2) }) }}>Take back</button>
          <p className="saved">Strengths are approximate. 1600 and above use Stockfish’s own rating scale{readToken() ? ', and in the opening it plays what Lichess players of that level play' : ''}.</p>
        </section>
      )}
      {choosing && <Library key={activeSide} training workspace={workspace} cards={cards} now={openedAt} onSide={switchSide}
        onOpen={(index) => { updateWorkspace(selectRepertoire(workspace, activeSide, index)); startTraining(activeSide, []) }}
        onCreate={(name) => { updateWorkspace(addRepertoire(workspace, activeSide, name)); openRepertoire() }} />}
      {training && (
        <section className="variation-panel" aria-label="Training">
          {more && more.moves > 0 && !slip && (
            <div className="notice"><p>You know every move here so far. The next lesson has {more.moves} new {more.moves === 1 ? 'move' : 'moves'}.</p>
              <button type="button" className="primary" onClick={() => { goTo([], more.variations); startTraining(activeSide, []) }}>Next lesson</button></div>
          )}
          <p className="task">{switching ? `${activeSide === 'w' ? 'White' : 'Black'} is done. ${activeSide === 'w' ? 'Black' : 'White'} is next…` : teach ? 'You will play it from memory in the next round.' : slip ? punished ? 'Well punished. Your line continues in a moment.' : 'This is your chance to punish a move outside your repertoire.' : !Object.keys(drillNode).length ? drill.only ? 'You played this line to the end.' : remaining ? starter ? 'Line finished! Coming up: the moves to repeat from memory.' : 'Line finished! Next one coming…' : today ? 'This part is reviewed. There are more positions for today in this repertoire.' : daily.skipped ? 'Today’s review is skipped. You can still practise.' : allDue ? 'Daily limit reached. The rest comes tomorrow.' : 'Everything is reviewed for today.' : opponentTurn ? 'Your opponent is thinking…' : 'Play the move from your repertoire.'}</p>
          <p className="tally-line"><span>This review</span><span>{drill.all ? quota(dueNow('w') + dueNow('b'), daily, limit) : today} left · {session.right} correct · {session.wrong} wrong</span></p>
          {reward && <p className="reward">{reward.days} {reward.days === 1 ? 'day' : 'days'} in a row, lines trained: {reward.lines}</p>}
          {repertoires[activeSide].notes?.[drillPath.join(' ')] && <p>{repertoires[activeSide].notes[drillPath.join(' ')]}</p>}
          <div className="move-toolbar actions">
          {finished && !remaining && start.length > 0 && today > 0 && <button type="button" className="primary" onClick={() => startTraining(activeSide, [])}>Train the rest</button>}
          <button type="button" onClick={() => startTraining(activeSide, start, drill.only)}>{drill.only ? 'Start again' : 'New line'}</button>
          <button type="button" disabled={opponentTurn || punished || Boolean(teach) || (!slip && !Object.keys(drillNode).length)} onClick={() => {
            if (slip) {
              setHint(slip.fen)
              setNote(`${slip.bestSan} is the best answer to ${slip.san}.`)
              setPunished(true)
              return
            }
            // Pomoć se broji kao promašaj, da se pozicija brzo vrati.
            const key = `${activeSide} ${drillPath.join(' ')}`
            saveCards(record(cards, activeSide, drillPath, Object.keys(drillNode), null))
            setFailed(key)
            setHint(key)
          }}>Show move</button>
          </div>
          <details className="session">
            <summary>Review options<small>{limit ? `Daily limit ${limit}` : 'No daily limit'}</small></summary>
            {!drill.only && <label className="check"><input type="checkbox" checked={slips} onChange={(e) => { setSlips(e.target.checked); try { localStorage.setItem(slipsKey, e.target.checked ? '1' : '0') } catch { /* vrijedi do osvježavanja */ } }} />Opponent sometimes makes a mistake in this opening for me to punish</label>}
            <div className="move-toolbar">
              <label>Daily limit <select value={limit} onChange={(e) => changeLimit(Number(e.target.value))}>{limits.map((n) => <option key={n} value={n}>{n || 'none'}</option>)}</select></label>
              {allDue > 0 && <button type="button" className="quiet" onClick={() => saveDaily({ ...daily, skipped: !daily.skipped })}>{daily.skipped ? 'Review today after all' : 'Skip today'}</button>}
            </div>
          </details>
          {slips && !drill.only && !slipStops.size && (!lessonNow || lessonNow.learned === lessonNow.total) && <p className="saved">No opponent mistakes to punish yet: “{bookName}” is too short inside its opening. Add longer lines and they will appear.</p>}
          {allDue > today && <p className="saved">{allDue} waiting in total. The backlog is spread over the next days.</p>}
        </section>
      )}
      {tab === 'rep' && !repOpen && making === 'guide' && <section className="variation-panel" aria-label="Choose an opening"><Guide side={activeSide} onStart={startLesson} onGames={(color) => { switchSide(color); setMaking('games') }} onOwn={(color) => { switchSide(color); setMaking(null) }} onCancel={() => setMaking(null)} /></section>}
      {tab === 'rep' && !repOpen && making === 'games' && <FromGames on={fen} onPeek={setPeek} side={activeSide} onSide={switchSide} onAccounts={() => setMe(readMe(localStorage))} onCancel={() => setMaking(null)}
        onAdd={(lines) => { updateWorkspace(addReady(workspace, activeSide, 'From my games', addLines({}, lines))); openRepertoire() }} />}
      {tab === 'rep' && !repOpen && !making && <>
        <Library key={activeSide} onGuide={() => setMaking('guide')} onGames={() => setMaking('games')} workspace={workspace} cards={cards} now={openedAt} onSide={switchSide}
          onOpen={(index) => { updateWorkspace(selectRepertoire(workspace, activeSide, index)); openRepertoire() }}
          onCreate={(name) => { updateWorkspace(addRepertoire(workspace, activeSide, name)); openRepertoire() }} />
        <section className="variation-panel" aria-label="More">
          <details className="ready"><summary>Ready-made repertoires for {activeSide === 'w' ? 'White' : 'Black'}</summary>
            <p>Answers to the most common moves in master games, checked by Stockfish. Added as a separate repertoire you can edit.</p>
            <Starters side={activeSide} onAdd={addReadyRepertoire} />
          </details>
          <div className="tool">
            <h3>Backup</h3>
            <p>Contains your repertoires, training progress, puzzles and streak. Save one outside the browser from time to time, or use it to move to another device.</p>
            <div className="move-toolbar">
              <button type="button" onClick={exportBackup}>Export backup</button>
              <label className="file-button">Restore backup<input type="file" accept=".json,application/json" onChange={restoreBackup} /></label>
            </div>
          </div>
        </section>
      </>}
      {editing && <section className="variation-panel" aria-label="Repertoire" data-sub={sub}>
        <div className="subtabs">
          {[['moves', 'Moves'], ['stats', 'Coverage'], ['lines', 'Lines'], ['tools', 'Tools']].map(([id, label]) => (
            <button type="button" key={id} aria-pressed={sub === id} onClick={() => setSub(id)}>{label}</button>
          ))}
        </div>
        {saveStatus === 'failed' && (
          <div><button type="button" onClick={() => save(workspace)}>Try saving again</button></div>
        )}
        <Study
          key={activeSide}
          side={activeSide}
          active={sub === 'moves' && !puzzle}
          onPeek={setPeek}
          repertoire={repertoires[activeSide]}
          onChange={(next) => {
            if (next.history !== history && next.notes === repertoires[activeSide].notes && next.marks === repertoires[activeSide].marks && next.chapters === repertoires[activeSide].chapters) goTo(next.history, next.variations)
            else updateWorkspace({ ...workspace, repertoires: { ...repertoires, [activeSide]: next } })
          }}
          onModel={(next) => { setSelected(null); setNote(''); setModel(next); setTab('model') }}
          onTrain={(path, only) => startTraining(activeSide, path, only)}
          line={line}
          draft={draft !== null}
          onLine={(path, name) => { goTo(path); setTip(path); setDraft(name ?? null) }}
          counting={sub === 'stats'}
          assisted={assisted}
          onAssisted={(next) => { setAssisted(next); try { localStorage.setItem(assistKey, next ? '1' : '0') } catch { /* izbor vrijedi do osvježavanja */ } }}
          best={five}
          bestLines={five ? five.lines.slice(0, 5).map((l) => ({ cp: game.turn() === 'w' ? l.cp : -l.cp, line: toSan(fen, l.pv) })) : []}
          onPlayLine={playLine}
        />
      </section>}
      {editing && sub === 'lines' && (
        <Progress repertoire={repertoires[activeSide]} side={activeSide} cards={cards} now={openedAt}
          onTrain={(path) => startTraining(activeSide, path)} />
      )}
      </div>
    </main>
  )
}

