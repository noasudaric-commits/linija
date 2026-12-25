import assert from 'node:assert/strict'
import test from 'node:test'
import { cardOf, dueCount, quota, readDaily, readLimit, record } from '../src/schedule.ts'
import { idea, reason } from '../src/candidates.ts'

const day = 86_400_000

test('old progress is kept, and different moves in one position are tracked apart', () => {
  const old = { 'w e4 e5': { step: 3, due: 5 * day } }
  assert.equal(cardOf(old, 'w', ['e4', 'e5'], ['Nf3']).step, 3)
  const next = record(old, 'w', ['e4', 'e5'], ['Nf3'], 'Nf3', 6 * day)
  assert.deepEqual(next['w e4 e5'], old['w e4 e5'])
  assert.equal(cardOf(next, 'w', ['e4', 'e5'], ['Nf3']).step, 4)
  const missed = record(next, 'w', ['e4', 'e5'], ['Bc4'], null, 6 * day)
  assert.equal(cardOf(missed, 'w', ['e4', 'e5'], ['Bc4']).step, 0)
  assert.equal(cardOf(missed, 'w', ['e4', 'e5'], ['Nf3']).step, 4)
})

test('a missed position is due again at once', () => {
  const tree = { e4: { e5: {} } }
  assert.equal(dueCount(tree, [], 'w', record({}, 'w', [], ['e4'], null, 500), 100), 1)
  assert.equal(dueCount(tree, [], 'w', record({}, 'w', [], ['e4'], 'e4', 500), 100), 0)
})

test('daily limit and skipping hold the backlog back', () => {
  const today = new Date(2026, 11, 24)
  const empty = readDaily({ getItem: () => 'oštećeno' }, today)
  assert.equal(quota(64, empty, 30), 30)
  assert.equal(quota(64, { ...empty, done: 25 }, 30), 5)
  assert.equal(quota(64, { ...empty, done: 40 }, 30), 0)
  assert.equal(quota(64, empty, 0), 64)
  assert.equal(quota(64, { ...empty, skipped: true }, 0), 0)
  const saved = { getItem: () => JSON.stringify({ ...empty, done: 7 }) }
  assert.equal(readDaily(saved, today).done, 7)
  assert.equal(readDaily(saved, new Date(2026, 11, 25)).done, 0)
  assert.equal(readLimit({ getItem: () => null }), 30)
  assert.equal(readLimit({ getItem: () => 'x' }), 30)
})

test('explanations state only what the position shows', () => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
  assert.equal(idea(start, 'e4'), 'takes the centre')
  assert.equal(idea(start, 'a3'), '')
  assert.equal(idea('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'Nf3'), 'develops the knight and attacks the pawn on e5')
  assert.equal(idea('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'exd5'), 'captures a pawn and takes the centre')
  assert.equal(idea('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 'Qxf7#'), 'gives checkmate')
  const row = { san: 'e4', name: '', mine: false, cp: 30, share: 0.46, score: 0.54, n: 5000 }
  assert.equal(reason(start, row, [row]), 'Why e4: takes the centre, it is Stockfish’s top choice, it is played in 46% of games and it scores 54%.')
})
