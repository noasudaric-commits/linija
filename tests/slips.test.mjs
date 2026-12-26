import assert from 'node:assert/strict'
import test from 'node:test'
import { obvious, openingStops, slipsIn } from '../src/slips.ts'
import { bots, pickWeak, readBot } from '../src/opponent.ts'
import { addLines } from '../src/train.ts'
import { plural } from '../src/plural.ts'

test('slips are inaccuracies and mistakes outside the repertoire, never blunders', () => {
  const lines = [{ san: 'a', cp: 0 }, { san: 'b', cp: -30 }, { san: 'c', cp: -70 }, { san: 'd', cp: -150 }, { san: 'e', cp: -400 }, { san: 'f', cp: -80 }]
  assert.deepEqual(slipsIn(lines, ['f']).map((l) => l.san), ['c', 'd'])
})

test('mate and an undefended piece are too obvious', () => {
  assert.equal(obvious('rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2', 'd8h4'), true)
  assert.equal(obvious('rnb1kbnr/pppp1ppp/8/4p1q1/8/3P4/PPP1PPPP/RNBQKBNR w KQkq - 0 3', 'c1g5'), true)
  assert.equal(obvious('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'e4d5'), false)
})

test('mistakes come only from the opening the repertoire is about', () => {
  const tree = addLines({}, ['e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6', 'e4 c5 Nf3 d6 d4 cxd4', 'e4 e5 Nf3 Nf6 Nxe5 d6'])
  const stops = (title) => openingStops(tree, 'w', title).stops.map((p) => p.join(' ')).sort()
  assert.deepEqual(stops('Ruy lopez'), ['e4 e5 Nf3 Nc6 Bb5', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4'])
  assert.deepEqual(openingStops(tree, 'w', 'Ruy lopez').openings, ['Ruy Lopez'])
  const every = stops('Main repertoire')
  assert.ok(every.includes('e4 c5 Nf3') && every.includes('e4 e5 Nf3 Nc6 Bb5') && !every.includes('e4 e5 Nf3'))
})

test('a black repertoire, a parent opening and a short repertoire', () => {
  const kann = addLines({}, ['e4 c6 d4 d5 Nc3 dxe4'])
  assert.deepEqual(openingStops(kann, 'b', 'My Caro-Kann').stops[0].length % 2, 0)
  assert.ok(openingStops(kann, 'b', 'My Caro-Kann').stops.some((p) => p.join(' ') === 'e4 c6'))
  const queens = addLines({}, ['d4 d5 c4 e6 Nc3'])
  assert.ok(openingStops(queens, 'w', "Queen's Gambit").stops.some((p) => p.join(' ') === 'd4 d5 c4'))
  assert.deepEqual(openingStops({}, 'w', 'Ruy Lopez').stops, [])
})

test('a weak bot prefers better moves but can pick others', () => {
  const lines = [{ cp: 50, pv: ['a'] }, { cp: -100, pv: ['b'] }]
  assert.equal(pickWeak(lines, 100, 0), 'a')
  assert.equal(pickWeak(lines, 100, 0.99), 'b')
  assert.equal(pickWeak(lines, 10, 0.99), 'a')
  assert.deepEqual(bots, [800, 1200, 1600, 2000, 2400, 3000])
  assert.equal(readBot({ getItem: () => '777' }), 1200)
})

test('nouns follow the number', () => assert.deepEqual([0, 1, 2].map((n) => plural(n, 'move', 'moves')), ['0 moves', '1 move', '2 moves']))
