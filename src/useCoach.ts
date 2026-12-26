import { useEffect, useMemo, useState } from 'react'
import { Chess, type Color, type Square } from 'chess.js'
import { readToken } from './account.ts'
import { see } from './engine.ts'
import { clampLevel, confirmed, hints, nextLevel, ownMove, passed, positions, resultOf, spoken, threatOf, verdict, weakLabels, type Threat } from './coach.ts'
import { doubtful, reviewRows, type Look } from './gamereview.ts'
import { botMove, readBot } from './opponent.ts'
import { mated } from './score.ts'

const gameKey = 'linija:coach', settingsKey = 'linija:coach-set'
/** `looks[i]` je ocjena pozicije nakon i poteza; `ok` je broj poteza nakon kojeg je igrač odlučio nastaviti unatoč pogrešci. */
type Game = { side: Color; rating: number; path: string[]; looks: Look[]; help: number; ok: number; resigned?: boolean }
export type Settings = { rating: number; adapt: boolean; stop: boolean; threats: boolean; suggest: boolean; bar: boolean; voice: boolean; /** Stockfishova procjena i linije tijekom partije. */ engine: boolean }

const read = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? 'null') } catch { return null } }
const write = (key: string, value: unknown) => { try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* vrijedi do osvježavanja */ } }

function readGame(): Game | null {
  const saved = read<Game>(gameKey)
  try { return saved && ['w', 'b'].includes(saved.side) && Array.isArray(saved.looks) && positions(saved.path) ? { ...saved, rating: clampLevel(Number(saved.rating) || 1200) } : null } catch { return null }
}

const look = async (fen: string, depth: number): Promise<Look> => {
  const game = new Chess(fen)
  return game.isGameOver() ? { cp: game.isCheckmate() ? -mated : 0, best: '', pv: [] } : see(fen, depth)
}

export function useCoach(active: boolean) {
  const [game, setGame] = useState(readGame)
  const [settings, setSettings] = useState<Settings>(() => ({ rating: clampLevel(readBot(localStorage)), adapt: true, stop: true, threats: true, suggest: false, bar: false, voice: false, engine: false, ...read<Partial<Settings>>(settingsKey) }))
  const [choosing, setChoosing] = useState(false)
  const [found, setFound] = useState<{ key: string; threat: Threat | null } | null>(null)
  const [asked, setAsked] = useState({ key: '', step: 0 })
  const [problem, setProblem] = useState(false)
  const [tries, setTries] = useState(0)

  const path = useMemo(() => game?.path ?? [], [game?.path])
  const looks = useMemo(() => game?.looks ?? [], [game?.looks])
  const side = game?.side ?? 'w'
  const key = path.join(' ')
  const fens = useMemo(() => positions(path), [path])
  const fen = fens.at(-1)!
  const known = looks.length > path.length
  const board = useMemo(() => { const g = new Chess(); for (const san of path) g.move(san); return g }, [path])
  const over = useMemo(() => (game ? resultOf(board, side, Boolean(game.resigned)) : null), [game, board, side])
  const rows = useMemo(() => (looks.length > 1 ? reviewRows(path.slice(0, looks.length - 1), looks) : []), [path, looks])
  const turn = board.turn()
  const mine = turn === side
  const running = active && game !== null && !choosing
  /** Potez za koji igrač još nije odlučio hoće li ga vratiti. */
  const held = settings.stop && known && !mine && !over && rows.length > 0 && weakLabels.includes(rows.at(-1)!.label) && game?.ok !== path.length

  useEffect(() => { if (game) write(gameKey, game) }, [game])

  // Svaka pozicija se ocjenjuje jednom. Prije nego što nešto nazove pogreškom ili žrtvom, trener pogleda dublje.
  useEffect(() => {
    if (!running || !game || known) return
    let alive = true
    void (async () => {
      const i = looks.length
      const next = [...looks, await look(fens[i], 13)]
      if (i > 0 && alive) {
        const rows = reviewRows(path.slice(0, i), next)
        const my = (i % 2 === 1) === (side === 'w')
        if (rows[i - 1].label === 'inaccuracy' || weakLabels.includes(rows[i - 1].label) || (my && doubtful(rows, fens).includes(i - 1))) {
          next[i - 1] = await look(fens[i - 1], 17)
          next[i] = await look(fens[i], 17)
        }
      }
      if (alive) { setProblem(false); setGame((g) => (g && g.path.join(' ') === key && g.looks.length === i ? { ...g, looks: next } : g)) }
    })().catch(() => { if (alive) setProblem(true) })
    return () => { alive = false }
  }, [running, key, looks.length, tries]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!running || !game || !known || mine || over || held) return
    let alive = true
    Promise.all([botMove(fen, game.rating, readToken()), new Promise((r) => setTimeout(r, 900))]).then(
      ([san]) => { if (alive) setGame((g) => (g && g.path.join(' ') === key ? { ...g, path: [...g.path, san] } : g)) },
      () => { if (alive) setProblem(true) })
    return () => { alive = false }
  }, [running, key, known, held, over, tries]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const pass = running && known && mine && !over ? passed(fen) : null
    if (!pass) return
    let alive = true
    look(pass, 13).then(async (l) => {
      const threat = threatOf(fen, looks[path.length], l)
      const sure = threat && alive && confirmed(fen, threat, await look(new Chess(pass).move({ from: threat.from, to: threat.to, promotion: 'q' }).after, 16))
      if (alive) setFound({ key, threat: sure ? threat : null })
    }, () => { /* prijetnja se tada ne spominje */ })
    return () => { alive = false }
  }, [running, key, known]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Trener je završio svoje provjere, pa engine smije gledati poziciju bez čekanja u redu. */
  const settled = running && known && !over && (held || (mine && (board.inCheck() || found?.key === key)))
  const threat = mine && !over && found?.key === key ? found.threat : null
  const steps = useMemo(() => (known && mine && !over ? hints(fen, looks[path.length], threat) : []), [known, mine, over, fen, looks, path, threat])
  const step = asked.key === key ? asked.step : 0
  const hint = step ? steps[step - 1] : undefined

  /** Zadnji igračev potez koji je već ocijenjen. */
  const at = mine ? path.length - 2 : path.length - 1
  const row = at >= 0 ? rows[at] : undefined
  /** Ocjena igračeva poteza, a zatim ono što trener kaže o trenutačnoj poziciji. */
  const [said, now] = useMemo((): [string[], string[]] => {
    if (!game) return [[], []]
    if (!path.length) return [[], [side === 'w' ? 'You have White. Take space in the centre, bring out your knights and bishops, and castle early.' : 'You have Black, so I start. Answer in the centre, bring out your pieces and castle early.']]
    const said = row ? [verdict(fens[at], fens[at + 1], row, looks[at], looks[at + 1], at, !held)] : []
    if (over) return [over.result === 'win' ? [] : said, [over.text]]
    if (!mine) return [said, []]
    const last = rows[path.length - 1]
    return [said, [last ? ownMove(fens[path.length - 1], last) : '', board.inCheck() ? 'You are in check.' : threat?.text ?? ''].filter(Boolean)]
  }, [game, path, side, row, fens, at, looks, held, over, mine, rows, board, threat])

  // Naglas ide svaka rečenica jednom, i tek kad je poznata i prijetnja.
  const heard = board.inCheck() || over || !path.length || found?.key === key
  const talking = !running || !settings.voice || !known ? '' : hint ? hint.text : mine || over ? (heard ? now.join(' ') : '') : said.join(' ')
  useEffect(() => {
    if (!talking || !('speechSynthesis' in window)) return
    const say = new SpeechSynthesisUtterance(spoken(talking))
    say.lang = 'en-US'
    const timer = setTimeout(() => speechSynthesis.speak(say), 350)
    return () => { clearTimeout(timer); speechSynthesis.cancel() }
  }, [talking])

  const back = (plies: number) => { setAsked({ key: '', step: 0 }); setGame((g) => g && { ...g, path: g.path.slice(0, -plies), looks: g.looks.slice(0, g.path.length - plies + 1), help: g.help + 1, ok: 0, resigned: undefined }) }
  const next = game && over && settings.adapt ? nextLevel(game.rating, over.result, game.help) : settings.rating
  const myTurn = running && mine && !over

  return {
    game, side, path, fen, rows, over, held, known, settled, problem, said, now, hint, step, steps: steps.length, settings, next, myTurn,
    setup: !game || choosing,
    busy: running && !over && !held && (!known || !mine),
    mood: held || (row && weakLabels.includes(row.label) && !mine) ? 'worried' as const : over?.result === 'win' || (row && ['best', 'great', 'brilliant'].includes(row.label)) ? 'happy' as const : 'calm' as const,
    /** Oznaka zadnjeg igračeva poteza, dok njegova figura još stoji na tom polju. */
    badge: row && board.get(moveTo(board, at))?.color === side ? { square: moveTo(board, at), label: row.label, ply: at } : undefined,
    refutation: held ? { from: fen, look: looks[path.length] } : undefined,
    white: known ? looks[path.length].cp * (turn === 'w' ? 1 : -1) : undefined,
    arrows: !running || over ? [] : [
      ...(threat && settings.threats ? [{ from: threat.from, to: threat.to, color: '#c5281c' }] : []),
      ...(hint?.from && hint.to ? [{ from: hint.from, to: hint.to, color: '#1f66e5' }] : settings.suggest && mine && known && steps[2]?.from ? [{ from: steps[2].from, to: steps[2].to!, color: '#1f66e5' }] : []),
    ],
    change: (part: Partial<Settings>) => { const all = { ...settings, ...part }; setSettings(all); write(settingsKey, all) },
    start: (color: Color) => {
      setGame({ side: color, rating: settings.rating, path: [], looks: [], help: 0, ok: 0 }); setChoosing(false); setProblem(false)
    },
    choose: (open: boolean) => { if (open && next !== settings.rating) { const all = { ...settings, rating: next }; setSettings(all); write(settingsKey, all) } setChoosing(open) },
    play: (san: string) => { if (myTurn) setGame((g) => g && { ...g, path: [...g.path, san], help: g.help + Number(settings.engine) }) },
    takeBack: () => back(1),
    undo: () => back(2),
    playOn: () => setGame((g) => g && { ...g, ok: g.path.length }),
    resign: () => setGame((g) => g && { ...g, resigned: true }),
    ask: () => { if (step < steps.length) { setAsked({ key, step: step + 1 }); setGame((g) => g && { ...g, help: g.help + 1 }) } },
    retry: () => { setProblem(false); setTries((n) => n + 1) },
  }
}

const moveTo = (board: Chess, ply: number) => board.history({ verbose: true })[ply]?.to as Square
export type Coach = ReturnType<typeof useCoach>
