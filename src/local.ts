import { statsInfo } from './statsInfo.ts'
import { epd, games, type Result, type Stats } from './explorer.ts'

/** Vlastita statistika iz javne Lichessove arhive (CC0): radi bez prijave. Dijelove slaže tools/pack.mjs. */
export const localBands = ['0', '1000', '1200', '1400', '1600', '1800', '2000', '2200', '2500']
export const shardCount = 128
export const bandKey = 'linija:band'
/** Zadano je 1600; prazan zapis je izbor majstora. */
export function readBand(storage: Pick<Storage, 'getItem'>): string {
  const saved = storage.getItem(bandKey)
  return saved === '' || (saved && localBands.includes(saved)) ? saved : '1600'
}
export function bandText(band: string): string {
  const next = localBands[localBands.indexOf(band) + 1]
  return band === '0' ? 'rating below 1000' : next ? `rating ${band}–${Number(next) - 1}` : `rating ${band}+`
}
export const sampleMonth = new Date(`${statsInfo.month}-15`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
const round = (n: number) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n)
export const sampleText = (band: string) => `${round(statsInfo.perBand[localBands.indexOf(band)])} Lichess games, ${bandText(band)}, blitz and rapid, ${sampleMonth}`

/** Kratki otisak pozicije (cyrb53), da datoteke ne nose cijeli FEN. */
export function keyOf(fen: string): { key: string; shard: number } {
  const text = epd(fen)
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return { key: (4294967296 * (2097151 & b) + (a >>> 0)).toString(36), shard: (a >>> 0) % shardCount }
}

/** Zapis pozicije: `potez brojevi|potez brojevi`, po tri broja (bijeli, remi, crni) za svaki rejting; prazan potez su svi rijetki zajedno. */
export type Shard = Record<string, string>

export function encode(rows: [string, number[]][]): string {
  return rows.map(([san, counts]) => {
    const last = counts.findLastIndex((n) => n > 0)
    return `${san} ${counts.slice(0, last + 1).map((n) => n || '').join(',')}`
  }).join('|')
}

export function decode(text: string, band: string): Stats {
  const at = localBands.indexOf(band) * 3
  const total = { white: 0, draws: 0, black: 0 }
  const moves: Stats['moves'] = []
  for (const row of text.split('|')) {
    const [san, list = ''] = row.split(' ')
    const counts = list.split(',')
    const [white, draws, black] = [0, 1, 2].map((i) => Number(counts[at + i]) || 0)
    total.white += white; total.draws += draws; total.black += black
    const move: Result = { white, draws, black }
    if (san && games(move)) moves.push({ san, ...move })
  }
  return { ...total, moves: moves.sort((a, b) => games(b) - games(a)) }
}

const shards = new Map<number, Promise<Shard>>()

function load(shard: number): Promise<Shard> {
  const known = shards.get(shard)
  if (known) return known
  const wanted = fetch(new URL(`stats/${shard}.json`, document.baseURI)).then((response) => {
    if (!response.ok) throw new Error()
    return response.json() as Promise<Shard>
  }).catch(() => {
    // Neuspjeh se ne pamti, pa sljedeći pokušaj opet pita.
    shards.delete(shard)
    throw new Error('Results by rating could not be loaded. Check your internet connection.')
  })
  shards.set(shard, wanted)
  return wanted
}

/** `null` znači da te pozicije nema u našem uzorku na tom rejtingu. */
export async function localStats(fen: string, band: string): Promise<Stats | null> {
  const { key, shard } = keyOf(fen)
  const text = (await load(shard))[key]
  const stats = text === undefined ? null : decode(text, band)
  return stats && games(stats) ? stats : null
}
