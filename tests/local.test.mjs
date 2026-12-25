import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import test from 'node:test'
import { Chess } from 'chess.js'
import { games } from '../src/explorer.ts'
import { bandText, decode, encode, keyOf, localBands, readBand, shardCount } from '../src/local.ts'
import { statsInfo } from '../src/statsInfo.ts'

const folder = new URL('../public/stats/', import.meta.url)
const lookup = (moves, band) => {
  const game = new Chess()
  for (const san of moves.split(' ').filter(Boolean)) game.move(san)
  const { key, shard } = keyOf(game.fen())
  const text = JSON.parse(readFileSync(new URL(`${shard}.json`, folder), 'utf8'))[key]
  return text === undefined ? null : decode(text, band)
}

test('a position survives packing, and rare moves count only in the total', () => {
  const counts = (band, wdl) => { const all = new Array(27).fill(0); all.splice(localBands.indexOf(band) * 3, 3, ...wdl); return all }
  const text = encode([['e4', counts('1600', [50, 4, 46])], ['d4', counts('1600', [60, 5, 45])], ['', counts('1600', [1, 0, 2])]])
  const stats = decode(text, '1600')
  assert.deepEqual(stats.moves.map((m) => m.san), ['d4', 'e4'])
  assert.deepEqual([stats.white, stats.draws, stats.black], [111, 9, 93])
  assert.equal(games(decode(text, '2500')), 0)
})

test('another move order leads to the same record', () => {
  const at = (moves) => { const g = new Chess(); moves.split(' ').forEach((m) => g.move(m)); return keyOf(g.fen()) }
  assert.deepEqual(at('d4 Nf6 c4 e6'), at('c4 e6 d4 Nf6'))
  assert.notEqual(at('d4 Nf6 c4 e6').key, at('d4 Nf6 c4 g6').key)
})

test('rating choice is remembered and starts at 1600', () => {
  const store = (value) => ({ getItem: () => value })
  assert.deepEqual([null, '', '2200', '1700', 'x'].map((v) => readBand(store(v))), ['1600', '', '2200', '1600', '1600'])
  assert.deepEqual(['0', '1600', '2500'].map(bandText), ['rating below 1000', 'rating 1600–1799', 'rating 2500+'])
})

test('the bundled sample is complete and plausible', () => {
  assert.equal(readdirSync(folder).length, shardCount)
  for (const [i, band] of localBands.entries()) {
    const start = lookup('', band)
    // Partije s manje od dva poteza i rijetki prvi potezi čine tek sitnu razliku.
    assert.ok(Math.abs(games(start) / statsInfo.perBand[i] - 1) < 0.02, `${band}: ${games(start)} / ${statsInfo.perBand[i]}`)
    assert.ok(start.moves.every((m) => new Chess().moves().includes(m.san)))
  }
  const start = lookup('', '1600')
  assert.equal(start.moves[0].san, 'e4')
  // Bijeli na početku ima malu prednost, a remija je u brzopotezu malo.
  const share = start.white / games(start)
  assert.ok(share > 0.47 && share < 0.54 && start.draws / games(start) < 0.08)
})
