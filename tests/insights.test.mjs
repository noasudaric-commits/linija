import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import { reviewCalc } from '../src/calc.ts'
import { classify } from '../src/classify.ts'
import { gameStat, insights, lossAt, phaseOf, readStats } from '../src/insights.ts'
import { commonPlans, listModels, toModel } from '../src/models.ts'

const play = (...moves) => { const g = new Chess(); moves.forEach((m) => g.move(m)); return g.fen() }

test('phases follow the material and the move number', () => {
  assert.equal(phaseOf(new Chess().fen(), 0), 'opening')
  assert.equal(phaseOf(new Chess().fen(), 30), 'middlegame')
  assert.equal(phaseOf('4k3/pp3ppp/8/8/8/8/PP3PPP/R3K3 w - - 0 1', 12), 'endgame')
})

test('mistakes are named by what can be checked on the board', () => {
  // Nakon 1.e4 e5 2.Qh5 Nc6 3.Qxe5+ skakač uzima damu.
  const before = play('e4', 'e5', 'Qh5', 'Nc6')
  const after = play('e4', 'e5', 'Qh5', 'Nc6', 'Qxe5+')
  assert.equal(classify(before, after, { cp: 0, best: 'g1f3' }, { cp: 800, best: 'c6e5' }), 'hanging')
  assert.equal(classify(before, after, { cp: 10000, best: '' }, { cp: 0, best: '' }), 'missedMate')
  assert.equal(classify(before, after, { cp: 0, best: '' }, { cp: 10000, best: '' }), 'allowedMate')
  assert.equal(lossAt([{ cp: 2500 }, { cp: -1500 }], 0), 0)
})

test('report averages only analysed moves and marks small samples', () => {
  const report = { id: 'a', day: '2026.12.01', color: 'w', score: 1, moves: ['e4', 'e5', 'a3'] }
  const fens = [play(), play('e4'), play('e4', 'e5'), play('e4', 'e5', 'a3')]
  const stat = gameStat(report, 'ja', fens, [{ cp: 30, best: '' }, { cp: -30, best: '' }, { cp: 30, best: 'g1f3' }, { cp: 170, best: 'g8f6' }])
  assert.deepEqual(stat.phases.opening, { n: 2, loss: 200 })
  assert.deepEqual(stat.kinds, { other: 1 })
  const list = Array.from({ length: 12 }, (_, i) => ({ ...stat, id: String(i), day: `2026.12.${10 + i}` }))
  const found = insights(list)
  assert.equal(found.worst, undefined)
  assert.equal(found.phases[0].small, true)
  assert.equal(found.trend.length, 2)
  assert.deepEqual([found.openings[0].n, found.openings[0].score, found.openings[0].small], [12, 1, false])
  assert.deepEqual(readStats({ getItem: () => '[{"id":1},null]' }), [])
})

test('calculation review finds the first reply that was overlooked', async () => {
  const start = play('e4', 'e5')
  // Pripremljene ocjene iz perspektive strane na potezu.
  const table = { [start]: { cp: 30, best: 'g1f3' }, [play('e4', 'e5', 'Qh5')]: { cp: 40, best: 'b8c6' }, [play('e4', 'e5', 'Qh5', 'g6')]: { cp: 700, best: 'h5e5' } }
  const review = await reviewCalc(start, ['Qh5'], ['Qh5', 'g6'], async (fen) => table[fen])
  assert.equal(review.best, 'Nf3')
  assert.deepEqual(review.candidates, [{ san: 'Qh5', cp: -40 }])
  assert.deepEqual(review.missed, { ply: 1, expected: 'Nc6', assumed: 'g6', cost: 740 })
  assert.deepEqual([review.endCp, review.verdict, review.next], [700, 'better', undefined])
})

test('model games prefer wins of your side and start at the shared position', () => {
  const p = (name) => ({ name, rating: 2700 })
  const raw = [['1', null], ['2', 'white'], ['3', 'black']].map(([id, winner]) => ({ id, winner, white: p('A'), black: p('B'), year: 2020 }))
  assert.deepEqual(listModels(raw, 'b').map((g) => [g.id, g.won]), [['3', true], ['1', null], ['2', false]])
  const model = toModel('1. Nf3 Nf6 2. c4 e6 3. d4 d5 *', 'x', play('d4', 'Nf6', 'c4', 'e6', 'Nf3'), 'w')
  assert.equal(model.start, 5)
})

const step = (fen, uci) => { const g = new Chess(fen); g.move({ from: uci.slice(0, 2), to: uci.slice(2, 4) }); return g.fen() }
const quiet = { cp: 100, best: 'e8d8', pv: ['e8d8'] }

test('missed tactics need a line that really wins material', () => {
  // Skakač s d5 skače na c7 i napada kralja i topa na a8.
  const fork = 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1'
  const line = { cp: 500, best: 'd5c7', pv: ['d5c7', 'e8d7', 'c7a8'] }
  assert.equal(classify(fork, step(fork, 'e1e2'), line, quiet), 'missedFork')
  assert.equal(classify(fork, step(fork, 'e1e2'), { ...line, pv: ['d5c7', 'e8d7'] }, { ...quiet, cp: 0 }), 'thrown')
  // Top na e1 veže skakača na e5 za kralja i u liniji ga uzima.
  const pin = '4k3/8/8/4n3/8/8/8/R5K1 w - - 0 1'
  assert.equal(classify(pin, step(pin, 'g1g2'), { cp: 400, best: 'a1e1', pv: ['a1e1', 'e8f7', 'e1e5'] }, quiet), 'missedPin')
  // Lovac s d3 otkriva topa na d1 prema dami na d8.
  const open = '3q2k1/5ppp/8/8/8/3B4/8/3R2K1 w - - 0 1'
  assert.equal(classify(open, step(open, 'g1f1'), { cp: 600, best: 'd3h7', pv: ['d3h7', 'g8h7', 'd1d8'] }, { cp: 100, best: 'g8f8', pv: ['g8f8'] }), 'missedDiscovery')
})

test('bad trades and lost pieces are told apart', () => {
  // Top uzima lovca na e5, a skakač ga vraća.
  const fen = '4k3/8/2n5/4b3/8/8/8/4R1K1 w - - 0 1'
  assert.equal(classify(fen, step(fen, 'e1e5'), { cp: 200, best: 'g1f2' }, { cp: 500, best: 'c6e5', pv: ['c6e5'] }), 'badTrade')
  const hang = '4k3/8/2n5/8/8/8/8/3R2K1 w - - 0 1'
  assert.equal(classify(hang, step(hang, 'd1d4'), { cp: 200, best: 'g1f2' }, { cp: 500, best: 'c6d4', pv: ['c6d4'] }), 'hanging')
})

test('plans count each arrival once per game and only your side', () => {
  const model = (moves) => ({ title: '', side: 'w', start: 0, moves: moves.split(' '), ply: 0, tries: 0, right: 0, total: 0 })
  const plans = commonPlans([model('e4 e5 Nf3 Nc6 O-O Nf6 Re1 d6 Nxe5 dxe5'), model('e4 c5 Nf3 d6 O-O e5 Rfe1+ Nf6'), model('d4 d5 Nf3 e6')])
  assert.deepEqual(plans, [{ move: 'e4', n: 2 }, { move: 'Nf3', n: 3 }, { move: 'O-O', n: 2 }, { move: 'Re1', n: 2 }])
})
