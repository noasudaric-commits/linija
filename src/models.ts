import { Chess } from 'chess.js'
import { readToken } from './account.ts'
import { signInText } from './explorer.ts'

export type ModelGame = { id: string; title: string; won: boolean | null }
export type Model = { title: string; side: 'w' | 'b'; start: number; moves: string[]; ply: number; tries: number; right: number; total: number }

type Player = { name: string; rating: number }
type Raw = { id: string; winner: 'white' | 'black' | null; white: Player; black: Player; year: number; month?: string }

/** Partije u kojima je tvoja strana pobijedila dolaze prve. */
export function listModels(raw: Raw[], side: 'w' | 'b'): ModelGame[] {
  const mine = side === 'w' ? 'white' : 'black'
  return raw.map((g) => ({ id: g.id, title: `${g.white.name} – ${g.black.name}, ${g.month?.split('-').reverse().map(Number).join('/') ?? g.year}`, won: g.winner === null ? null : g.winner === mine }))
    .sort((a, b) => Number(b.won === true) - Number(a.won === true) || Number(b.won === null) - Number(a.won === null)).slice(0, 6)
}

async function get(url: string) {
  const response = await fetch(url, { headers: readToken() ? { Authorization: `Bearer ${readToken()}` } : {} }).catch(() => { throw new Error('Lichess is not reachable. Check your internet connection.') })
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? signInText(true) : response.status === 429 ? 'Too many requests. Wait a minute.' : `Lichess: error ${response.status}.`)
  return response
}

export async function findModels(fen: string, side: 'w' | 'b'): Promise<ModelGame[]> {
  const { topGames = [] }: { topGames?: Raw[] } = await (await get(`https://explorer.lichess.org/masters?${new URLSearchParams({ fen, moves: '0', topGames: '15' })}`)).json()
  return listModels(topGames, side)
}

/** Partija može do iste pozicije doći drugim redom poteza, pa se početak traži po poziciji. */
export function toModel(pgn: string, title: string, fen: string, side: 'w' | 'b'): Model {
  const game = new Chess()
  game.loadPgn(pgn)
  const same = (a: string) => a.split(' ').slice(0, 4).join(' ') === fen.split(' ').slice(0, 4).join(' ')
  const history = game.history({ verbose: true })
  const start = Math.max(0, history.findIndex((m) => same(m.after)) + 1)
  return { title, side, start, moves: history.map((m) => m.san), ply: start, tries: 0, right: 0, total: 0 }
}

export async function loadModel(game: ModelGame, fen: string, side: 'w' | 'b') {
  return toModel(await (await get(`https://explorer.lichess.org/masters/pgn/${encodeURIComponent(game.id)}`)).text(), game.title, fen, side)
}

export type Plan = { move: string; n: number }

/** Potezi koje tvoja strana u sljedećih deset poteza igra u barem dvije petine partija. Redoslijed prati prosječno vrijeme poteza. */
export function commonPlans(models: Model[]): Plan[] {
  const found = new Map<string, { n: number; at: number }>()
  for (const { moves, start, side } of models) {
    const once = new Set<string>()
    moves.slice(start, start + 20).forEach((san, i) => {
      if (((start + i) % 2 === 0) !== (side === 'w')) return
      // Isti plan je isti dolazak figure na polje, bez obzira na uzimanje ili šah.
      const move = san.startsWith('O') ? san.replace(/[+#]/g, '') : san.replace(/^([KQRBN]?)[a-h1-8]?x?([a-h][1-8]).*$/, '$1$2').replace(/^[a-h]x?([a-h][1-8]).*$/, '$1')
      if (once.has(move)) return
      once.add(move)
      const old = found.get(move) ?? { n: 0, at: 0 }
      found.set(move, { n: old.n + 1, at: old.at + i })
    })
  }
  return [...found].filter(([, f]) => f.n >= 2 && f.n >= models.length * 0.4).sort((a, b) => b[1].n - a[1].n).slice(0, 6)
    .sort((a, b) => a[1].at / a[1].n - b[1].at / b[1].n).map(([move, { n }]) => ({ move, n }))
}

export async function findPlans(fen: string, side: 'w' | 'b', progress: (text: string) => void) {
  const { topGames = [] }: { topGames?: Raw[] } = await (await get(`https://explorer.lichess.org/masters?${new URLSearchParams({ fen, moves: '0', topGames: '15' })}`)).json()
  const chosen = listModels(topGames, side)
  const models: Model[] = []
  for (const [i, game] of chosen.entries()) {
    progress(`Reading game ${i + 1}/${chosen.length}…`)
    models.push(await loadModel(game, fen, side))
    await new Promise((r) => setTimeout(r, 250))
  }
  return { plans: commonPlans(models), n: models.length }
}
