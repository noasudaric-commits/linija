import { Chess } from 'chess.js'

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
  const response = await fetch(url).catch(() => { throw new Error('Lichess nije dostupan. Provjeri internet.') })
  if (!response.ok) throw new Error(response.status === 429 ? 'Previše zahtjeva, pričekaj minutu.' : `Lichess: greška ${response.status}.`)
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
