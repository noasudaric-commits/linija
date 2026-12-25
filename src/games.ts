import { Chess } from 'chess.js'
import { cardOf, record, type Cards } from './schedule.ts'
import type { Variations } from './variations.ts'
import type { Parked } from './library.ts'
import type { RepertoireSide } from './repertoireStorage.ts'

export type GameReport = {
  id: string; title: string; color: RepertoireSide; book: number; bookName: string; day: string; time?: string; score: number | null; moves: string[]; path: string[]
  played?: string; expected: string[]; kind: 'you' | 'gap' | 'end'
}

export function reviewGames(pgn: string, user: string, books: Record<RepertoireSide, Parked[]>): GameReport[] {
  const name = user.trim().toLowerCase()
  return pgn.split(/\n(?=\[Event )/).flatMap((text): GameReport[] => {
    const game = new Chess()
    try { game.loadPgn(text) } catch { return [] }
    const h = game.getHeaders()
    const color = h.White?.toLowerCase() === name ? 'w' : h.Black?.toLowerCase() === name ? 'b' : null
    const moves = game.history()
    if (!color || !moves.length || h.FEN) return []
    // Partija se uspoređuje s repertoarom koji je prati najdulje.
    const follow = (root: Variations) => {
      let node = root
      let i = 0
      while (i < moves.length && Object.hasOwn(node, moves[i])) node = node[moves[i++]]
      return { node, i }
    }
    const matches = books[color].map((book) => follow(book.repertoire.variations))
    const book = matches.reduce((best, m, j) => (m.i > matches[best].i ? j : best), 0)
    const { node, i } = matches[book]
    const expected = Object.keys(node)
    const mine = (i % 2 === 0) === (color === 'w')
    const kind = !expected.length || i === moves.length ? 'end' : mine ? 'you' : 'gap'
    const won = { '1-0': 'w', '0-1': 'b' }[h.Result ?? '']
    return [{ day: h.UTCDate || h.Date || '', time: h.UTCTime || '', score: won ? Number(won === color) : h.Result === '1/2-1/2' ? 0.5 : null, id: h.Link || h.Site?.startsWith('http') && h.Site || moves.join(' '), book, bookName: books[color][book].name, title: `${h.White} – ${h.Black} ${h.Result ?? ''}`, color, moves, path: moves.slice(0, i), played: moves[i], expected, kind }]
  })
}

export type Habit = { report: GameReport; count: number; reports: GameReport[] }

/** Odstupanja koja se ponavljaju: isti potez u istoj poziciji, najčešće prvo. */
export function habits(reports: GameReport[], kind: 'you' | 'gap'): Habit[] {
  const found = new Map<string, Habit>()
  for (const report of reports.filter((r) => r.kind === kind)) {
    const key = [report.color, ...report.path, report.played].join(' ')
    const reports = [...(found.get(key)?.reports ?? []), report]
    found.set(key, { report, count: reports.length, reports })
  }
  return [...found.values()].sort((a, b) => b.count - a.count)
}

/** Tvoj potez kojim se mjeri cijena: samo skretanje, ili odgovor na protivnikovo iznenađenje. */
export function costly(report: GameReport): { path: string[]; san: string } | null {
  const at = report.path.length + (report.kind === 'gap' ? 1 : 0)
  return report.moves[at] ? { path: report.moves.slice(0, at), san: report.moves[at] } : null
}

/** Pogođeni potezi iz novih partija računaju se kao ponavljanje, ali samo za pozicije koje su nove ili dospjele. */
export function applyGames(cards: Cards, reports: GameReport[], books: Record<RepertoireSide, Parked[]>, seen: string[], now: number) {
  let next = cards
  let hits = 0
  const fresh = reports.filter((r) => !seen.includes(r.id))
  for (const { color, book, path } of fresh) {
    let node = books[color][book]?.repertoire.variations ?? {}
    for (const [i, san] of path.entries()) {
      if (!Object.hasOwn(node, san)) break
      const before = path.slice(0, i)
      const card = cardOf(next, color, before, Object.keys(node))
      if ((i % 2 === 0) === (color === 'w') && (!card || card.due <= now)) {
        next = record(next, color, before, Object.keys(node), san, now)
        hits++
      }
      node = node[san]
    }
  }
  return { cards: next, hits, seen: [...fresh.map((r) => r.id), ...seen].slice(0, 1000) }
}

export type Site = 'Lichess' | 'Chess.com'

/** Zadnjih 50 partija s Lichessa ili zadnja dva mjeseca s partijama na Chess.comu. */
export async function downloadGames(site: Site, user: string, load: typeof fetch = fetch): Promise<string> {
  const get = async (url: string) => {
    const response = await load(url).catch(() => { throw new Error(`${site} is not reachable. Check your internet connection.`) })
    if (response.ok) return response
    throw new Error(response.status === 404 ? `${site}: there is no user with that name.`
      : response.status === 429 ? `${site}: too many requests, wait a minute.` : `${site}: error ${response.status}.`)
  }
  const name = encodeURIComponent(user.trim().toLowerCase())
  if (site === 'Lichess') return (await get(`https://lichess.org/api/games/user/${name}?max=50`)).text()
  const { archives }: { archives: string[] } = await (await get(`https://api.chess.com/pub/player/${name}/games/archives`)).json()
  const months: string[] = []
  for (const url of archives.slice(-2).reverse()) months.push((await (await get(`${url}/pgn`)).text()).trim())
  return months.join('\n\n')
}
