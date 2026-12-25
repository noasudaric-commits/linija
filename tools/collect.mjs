// Računa rezultate otvaranja po rejtingu iz javne Lichessove arhive (CC0, database.lichess.org).
// Arhiva se ne sprema: čitaju se samo okviri raspoređeni kroz cijeli mjesec, jedan po jedan, a ostaju brojevi.
//   node tools/collect.mjs 2026-11 200 <izlaz.json>   (200 komada po 16 MB, oko 3,2 GB prometa)
import { writeFileSync } from 'node:fs'
import { zstdDecompressSync } from 'node:zlib'

const [month, wanted, out] = [process.argv[2], Number(process.argv[3]), process.argv[4]]
const url = `https://database.lichess.org/standard/lichess_db_standard_rated_${month}.pgn.zst`
export const bands = [0, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500]
const speeds = /^\[Event "Rated (Blitz|Rapid)/
const depth = 24
/** Nastavak se počinje brojiti tek kad je pozicija viđena toliko puta; inače bi popis rijetkih poteza pojeo memoriju. */
const open = 30

const node = () => ({ n: 0, kids: null, c: new Uint32Array(bands.length * 3) })
const root = node()
const perBand = new Array(bands.length).fill(0)
let games = 0, seen = 0, bytes = 0, first = '9999', last = ''

function add(text) {
  seen++
  if (!speeds.test(text)) return
  const head = text.indexOf('\n\n')
  if (head < 0) return
  const tags = text.slice(0, head)
  const tag = (name) => { const i = tags.indexOf(`[${name} "`); return i < 0 ? '' : tags.slice(i + name.length + 3, tags.indexOf('"', i + name.length + 3)) }
  const result = { '1-0': 0, '1/2-1/2': 1, '0-1': 2 }[tag('Result')]
  const elo = (Number(tag('WhiteElo')) + Number(tag('BlackElo'))) / 2
  if (result === undefined || !(elo > 0) || tag('WhiteTitle') === 'BOT' || tag('BlackTitle') === 'BOT' || tag('Termination') === 'Abandoned') return
  const moves = text.slice(head + 2, head + 2600).replace(/\{[^}]*\}?/g, ' ').match(/(?:[KQRBN][a-h1-8]?[a-h1-8]?x?[a-h][1-8]|[a-h](?:x[a-h])?[1-8](?:=[QRBN])?|O-O(?:-O)?)[+#]?/g)
  if (!moves || moves.length < 2) return
  const band = bands.findLastIndex((b) => elo >= b)
  const day = tag('UTCDate')
  if (day < first) first = day
  if (day > last) last = day
  games++
  perBand[band]++
  let at = root
  at.n++
  at.c[band * 3 + result]++
  for (let i = 0; i < Math.min(depth, moves.length) && at.n > open; i++) {
    at.kids ??= new Map()
    let next = at.kids.get(moves[i])
    if (!next) at.kids.set(moves[i], next = node())
    next.n++
    next.c[band * 3 + result]++
    at = next
  }
}

async function get(from, to) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await fetch(url, { headers: { Range: `bytes=${from}-${to}` } })
      if (response.status !== 206) throw new Error(`HTTP ${response.status}`)
      const data = Buffer.from(await response.arrayBuffer())
      bytes += data.length
      return data
    } catch (error) {
      if (attempt === 4) throw error
      await new Promise((r) => setTimeout(r, 2000 * 2 ** attempt))
    }
  }
}

// Ispred svakog okvira stoji preskočivi zapis s njegovom veličinom, pa se može početi bilo gdje.
const marker = Buffer.from('502a4d1804000000', 'hex')
const size = Number((await fetch(url, { method: 'HEAD' })).headers.get('content-length'))
const started = Date.now()
const chunk = 16_000_000
const starts = Array.from({ length: wanted }, (_, i) => Math.floor((size * i) / wanted))
const read = (i) => (i < wanted ? get(starts[i], Math.min(size - 1, starts[i] + chunk)) : null)
let frames = 0
// Dok se jedan komad obrađuje, sljedeći već stiže; više od toga ne opterećuje javni poslužitelj.
let ahead = read(0)
for (let i = 0; i < wanted; i++) {
  const data = await ahead
  ahead = read(i + 1)
  ahead?.catch(() => {})
  for (let at = data.indexOf(marker); at >= 0 && at + 12 < data.length;) {
    const end = at + 12 + data.readUInt32LE(at + 8)
    if (end > data.length) break
    const parts = zstdDecompressSync(data.subarray(at + 12, end)).toString('latin1').split('\n\n[Event ')
    // Prva i zadnja partija u okviru mogu biti prerezane.
    for (const part of parts.slice(1, -1)) add(`[Event ${part}`)
    frames++
    at = data.indexOf(marker, end)
  }
  if (i % 5 === 4 || i === wanted - 1) console.log(`${i + 1}/${wanted}, okvira ${frames}, partija ${games} od ${seen}, ${(bytes / 1e9).toFixed(2)} GB, ${Math.round((Date.now() - started) / 1000)} s, memorija ${Math.round(process.memoryUsage().rss / 1e6)} MB, ${perBand.join(' ')}`)
}

const dump = (at) => [Array.from(at.c), at.kids ? Object.fromEntries([...at.kids].filter(([, k]) => k.n >= 5).map(([san, k]) => [san, dump(k)])) : 0]
writeFileSync(out, JSON.stringify({ month, first, last, games, seen, perBand, bands, tree: dump(root) }))
