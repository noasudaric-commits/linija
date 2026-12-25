import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import { difference } from '../src/glide.ts'
import { motionLevel } from '../src/motion.ts'
import { modes, readBest, runOver, survivalRating } from '../src/modes.ts'

const place = (fen) => fen.split(' ')[0]
const play = (fen, san) => { const g = new Chess(fen); g.move(san); return [place(fen), place(g.fen())] }

test('a move slides one piece and a capture removes the other', () => {
  const g = new Chess()
  assert.deepEqual(difference(...play(g.fen(), 'e4')), { slides: [{ from: 'e2', to: 'e4' }], gone: [], fresh: [] })
  const [before, after] = play('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'exd5')
  assert.deepEqual(difference(before, after), { slides: [{ from: 'e4', to: 'd5' }], gone: [{ square: 'd5', piece: 'p' }], fresh: [] })
  // Korak natrag vraća uzetu figuru.
  assert.deepEqual(difference(after, before), { slides: [{ from: 'd5', to: 'e4' }], gone: [], fresh: ['d5'] })
})

test('castling, en passant and promotion move the right pieces', () => {
  const castle = difference(...play('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', 'O-O')).slides
  assert.deepEqual(castle.map((s) => s.from + s.to).sort(), ['e1g1', 'h1f1'])
  assert.deepEqual(difference(...play('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', 'exd6')), { slides: [{ from: 'e5', to: 'd6' }], gone: [{ square: 'd5', piece: 'p' }], fresh: [] })
  const [before, after] = play('1n2k3/P7/8/8/8/8/8/4K3 w - - 0 1', 'axb8=Q+')
  assert.deepEqual(difference(before, after), { slides: [{ from: 'a7', to: 'b8' }], gone: [{ square: 'b8', piece: 'n' }], fresh: [] })
  assert.deepEqual(difference(after, before).slides, [{ from: 'b8', to: 'a7' }])
})

test('an unrelated position fades in instead of sliding', () => {
  const { slides, gone, fresh } = difference(place(new Chess().fen()), '8/8/2k5/8/3QK3/8/5n2/6r1')
  assert.deepEqual([slides, gone], [[], []])
  assert.ok(fresh.length >= 5)
})

test('motion follows the device unless chosen', () => {
  assert.deepEqual([motionLevel('auto', false), motionLevel('auto', true), motionLevel('full', true), motionLevel('off', false)], ['full', 'calm', 'full', 'off'])
})

test('survival gets harder every five puzzles and ends on the third miss', () => {
  assert.deepEqual([0, 4, 5, 10, 15, 20, 99].map(survivalRating), [900, 900, 1200, 1500, 1800, 2100, 2100])
  assert.equal(runOver({ solved: 9, missed: 2 }), false)
  assert.equal(runOver({ solved: 0, missed: 3 }), true)
  assert.equal(readBest({ getItem: () => 'x' }), 0)
  assert.equal(readBest({ getItem: () => '7' }), 7)
  assert.equal(new Set(modes.map((m) => m.id)).size, modes.length)
})
