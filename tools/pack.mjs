// Slaže brojeve iz tools/collect.mjs u male datoteke koje stranica učitava po potrebi.
//   node --experimental-strip-types tools/pack.mjs <ulaz.json> [najmanje partija po poziciji]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { Chess } from 'chess.js'
import { encode, keyOf, shardCount } from '../src/local.ts'

const raw = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const least = Number(process.argv[3] ?? 200)
const sum = (c) => c.reduce((a, b) => a + b, 0)
const positions = new Map()
const game = new Chess()
let skipped = 0

// Ista pozicija kroz drugi redoslijed poteza zbraja se, kao u Lichessovoj bazi.
function walk([, kids]) {
  if (!kids) return
  const key = game.fen().split(' ').slice(0, 4).join(' ')
  const at = positions.get(key) ?? new Map()
  positions.set(key, at)
  for (const [san, child] of Object.entries(kids)) {
    let move
    try { move = game.move(san) } catch { skipped++; continue }
    const old = at.get(move.san)
    at.set(move.san, old ? old.map((n, i) => n + child[0][i]) : child[0])
    walk(child)
    game.undo()
  }
}
walk(raw.tree)

const shards = Array.from({ length: shardCount }, () => ({}))
let kept = 0
for (const [fen, moves] of positions) {
  const total = [...moves.values()].reduce((n, c) => n + sum(c), 0)
  if (total < least) continue
  kept++
  const rows = [...moves].sort((a, b) => sum(b[1]) - sum(a[1]))
  // Rijetki potezi ostaju u ukupnom zbroju, ali bez vlastitog retka.
  const main = rows.filter(([, c], i) => i < 12 && sum(c) >= Math.max(5, total * 0.002))
  const rest = rows.filter((r) => !main.includes(r))
  const { key, shard } = keyOf(fen)
  if (shards[shard][key]) throw new Error(`Isti otisak za dvije pozicije: ${fen}`)
  shards[shard][key] = encode([...main, ...(rest.length ? [['', rest.reduce((all, [, c]) => all.map((n, i) => n + c[i]), new Array(27).fill(0))]] : [])])
}

rmSync('public/stats', { recursive: true, force: true })
mkdirSync('public/stats', { recursive: true })
let size = 0, packed = 0, biggest = 0
shards.forEach((s, i) => {
  const text = JSON.stringify(s)
  writeFileSync(`public/stats/${i}.json`, text)
  const gz = gzipSync(text).length
  size += text.length; packed += gz; biggest = Math.max(biggest, gz)
})
writeFileSync('src/statsInfo.ts', `// Piše tools/pack.mjs.\nexport const statsInfo = ${JSON.stringify({ month: raw.month, first: raw.first, last: raw.last, games: raw.games, perBand: raw.perBand })}\n`)
console.log({ pozicija: positions.size, zadržano: kept, nečitljivo: skipped, MB: size / 1e6, gzipMB: packed / 1e6, najvećaKB: biggest / 1e3 })
