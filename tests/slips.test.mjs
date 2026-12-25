import assert from 'node:assert/strict'
import test from 'node:test'
import { obvious, slipsIn, wander } from '../src/slips.ts'
import { bots, pickWeak, readBot } from '../src/opponent.ts'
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

test('a repertoire position is one where the opponent is to move', () => {
  const tree = { e4: { e5: { Nf3: { Nc6: { Bb5: {} } } } } }
  assert.deepEqual(wander(tree, 'w', () => 0), ['e4', 'e5', 'Nf3'])
  assert.deepEqual(wander(tree, 'b', () => 0), ['e4', 'e5', 'Nf3', 'Nc6'])
  assert.equal(wander({}, 'w'), null)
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
