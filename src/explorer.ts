export type Result = { white: number; draws: number; black: number }
export type Stats = Result & { moves: (Result & { san: string })[] }

export const allRatings = ['0', '1000', '1200', '1400', '1600', '1800', '2000', '2200', '2500']
export const allSpeeds: Record<string, string> = { bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', classical: 'classical' }
export type Filter = { ratings: string[]; speeds: string[] }
export const defaultFilter: Filter = { ratings: ['1200', '1400'], speeds: ['blitz', 'rapid'] }

/** Bez filtra je riječ o bazi majstora. */
export const statsKey = (filter: Filter | null, fen: string) => `${filter ? `${filter.ratings.join()};${filter.speeds.join()}` : 'Majstori'}|${epd(fen)}`

export function filterText({ ratings, speeds }: Filter) {
  const top = allRatings[allRatings.indexOf(ratings.at(-1)!) + 1]
  const next = ratings.every((x, i) => !i || allRatings.indexOf(x) === allRatings.indexOf(ratings[i - 1]) + 1)
  const range = next ? `${ratings[0]}${top ? `–${Number(top) - 1}` : '+'}` : ratings.join(', ')
  return `Rating ${range}, ${speeds.map((x) => allSpeeds[x]).join(', ').replace(/, ([^,]*)$/, ' and $1')}`
}

export function readFilter(raw: string | null): Filter {
  try {
    const saved = JSON.parse(raw ?? 'null')
    const ratings = allRatings.filter((x) => saved.ratings.includes(x))
    const speeds = Object.keys(allSpeeds).filter((x) => saved.speeds.includes(x))
    return ratings.length && speeds.length ? { ratings, speeds } : defaultFilter
  } catch { return defaultFilter }
}
export const epd = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
export const games = (r: Result) => r.white + r.draws + r.black
/** Ispod sto partija postoci lako zavaraju. */
export const small = (r: Result) => games(r) < 100
export const percent = (part: number, whole: number) => (whole ? Math.round((100 * part) / whole) : 0)

/** Udio partija u kojima je protivnik odigrao potez na koji imaš odgovor. */
export function coverage(stats: Stats, covered: string[]) {
  return percent(stats.moves.filter((m) => covered.includes(m.san)).reduce((sum, m) => sum + games(m), 0), games(stats))
}

/** Lichess traži prijavu: za rejting uvijek, a za bazu majstora ako je prestane davati bez nje. */
export const signInText = (masters: boolean) => (masters ? 'Lichess now asks you to sign in to see master games.' : 'Connect Lichess to see statistics by rating.')
export const needsSignIn = (text: string) => text === signInText(true) || text === signInText(false)

export async function fetchStats(fen: string, filter: Filter | null, token: string): Promise<Stats> {
  // Bez rejtinga pita bazu majstora, koja radi i bez prijave.
  const query = new URLSearchParams(filter ? { variant: 'standard', fen, ratings: filter.ratings.join(), speeds: filter.speeds.join(), moves: '12', topGames: '0', recentGames: '0' } : { fen, moves: '12', topGames: '0' })
  const response = await fetch(`https://explorer.lichess.org/${filter ? 'lichess' : 'masters'}?${query}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    .catch(() => { throw new Error('Lichess is not reachable. Check your internet connection.') })
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? signInText(!filter) : response.status === 429 ? 'Too many requests. Wait a minute.' : `Lichess: error ${response.status}.`)
  const { white, draws, black, moves }: Stats = await response.json()
  // Sprema se samo ono što se prikazuje, da stane više pozicija.
  return { white, draws, black, moves: moves.map(({ san, white, draws, black }) => ({ san, white, draws, black })) }
}
