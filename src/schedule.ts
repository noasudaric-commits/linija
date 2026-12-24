import type { Variations } from './variations.ts'

export type Card = { step: number; due: number }
export type Cards = Record<string, Card>

const days = [0, 1, 3, 7, 16, 35, 90]

/** Točan odgovor odgađa ponavljanje, pogrešan vraća poziciju na početak. */
export function review(card: Card | undefined, correct: boolean, now: number): Card {
  const step = correct ? Math.min((card?.step ?? 0) + 1, days.length - 1) : 0
  return { step, due: now + days[step] * 86_400_000 }
}

const moveKey = (side: 'w' | 'b', path: string[], san: string) => `${side} ${path.join(' ')} > ${san}`

/** Napredak vrijedi za poziciju i tvoj potez. Stariji zapis bez poteza vrijedi dok pozicija ne dobije novi. */
export function cardOf(cards: Cards, side: 'w' | 'b', path: string[], moves: string[]): Card | undefined {
  const known = moves.flatMap((san) => cards[moveKey(side, path, san)] ?? [])
  return known.length ? known.reduce((a, b) => (b.due > a.due ? b : a)) : cards[`${side} ${path.join(' ')}`]
}

/** Pogrešno odigrana pozicija čeka odmah, bez obzira na sat. */
const isDue = (card: Card | undefined, now: number) => !card || card.step === 0 || card.due <= now

/** Broji pozicije na potezu igrača koje su nove ili dospjele. */
export function dueCount(node: Variations, path: string[], side: 'w' | 'b', cards: Cards, now: number): number {
  const children = Object.entries(node)
  if (!children.length) return 0
  const mine = (path.length % 2 === 0) === (side === 'w')
  const own = mine && isDue(cardOf(cards, side, path, Object.keys(node)), now) ? 1 : 0
  return children.reduce((sum, [san, next]) => sum + dueCount(next, [...path, san], side, cards, now), own)
}

/** `played` je pogođeni potez; bez njega je pogreška, pa se vraćaju svi spremljeni potezi te pozicije. */
export function record(cards: Cards, side: 'w' | 'b', path: string[], moves: string[], played: string | null, now = Date.now()): Cards {
  const next = review(cardOf(cards, side, path, moves), played !== null, now)
  return { ...cards, ...Object.fromEntries((played === null ? moves : [played]).map((san) => [moveKey(side, path, san), next])) }
}

export type Daily = { day: string; done: number; skipped: boolean }
export const dailyKey = 'linija:daily'
export const limitKey = 'linija:limit'
export const limits = [10, 20, 30, 50, 0]

export function readDaily(storage: Pick<Storage, 'getItem'>, today: Date): Daily {
  const day = today.toDateString()
  try {
    const saved = JSON.parse(storage.getItem(dailyKey) ?? 'null')
    if (saved?.day === day && Number.isInteger(saved.done)) return { day, done: saved.done, skipped: saved.skipped === true }
  } catch { /* novi dan */ }
  return { day, done: 0, skipped: false }
}

/** Bez granice je 0. */
export function readLimit(storage: Pick<Storage, 'getItem'>): number {
  const saved = Number(storage.getItem(limitKey) ?? 30)
  return limits.includes(saved) ? saved : 30
}

/** Koliko pozicija još dolazi danas; zaostatak se raspoređuje na sljedeće dane. */
export function quota(due: number, daily: Daily, limit: number): number {
  return daily.skipped ? 0 : limit ? Math.min(due, Math.max(0, limit - daily.done)) : due
}

/** Napredak iz sigurnosne kopije; null ako ga nema ili nije ispravan. */
export function parseCards(backup: string): Cards | null {
  const training: unknown = JSON.parse(backup).training
  if (typeof training !== 'object' || training === null || Array.isArray(training)) return null
  const valid = Object.values(training).every((c) => Number.isFinite(c?.step) && Number.isFinite(c?.due))
  return valid ? (training as Cards) : null
}

export const cardsKey = 'linija:cards'

/** Spremljeni napredak; oštećen zapis ne smije srušiti aplikaciju. */
export function readCards(storage: Pick<Storage, 'getItem'>): Cards {
  try { return parseCards(`{"training":${storage.getItem(cardsKey) ?? '{}'}}`) ?? {} } catch { return {} }
}

/** Kopija za spas: izvorni zapis repertoara, uz ostale podatke ako se zapis da pročitati. */
export function rescueCopy(raw: string, extra: object): string {
  try { return JSON.stringify({ ...JSON.parse(raw), ...extra }) } catch { return raw }
}

/** Koliko pozicija na tvom potezu postoji, koliko ih znaš i koliko čeka. */
export function progress(node: Variations, path: string[], side: 'w' | 'b', cards: Cards, now: number) {
  const total = { total: 0, learned: 0, due: 0 }
  const walk = (branch: Variations, line: string[]) => {
    const children = Object.entries(branch)
    if (children.length && (line.length % 2 === 0) === (side === 'w')) {
      const card = cardOf(cards, side, line, Object.keys(branch))
      total.total++
      if (card && card.step > 0) total.learned++
      if (isDue(card, now)) total.due++
    }
    for (const [san, next] of children) walk(next, [...line, san])
  }
  walk(node, path)
  return total
}
