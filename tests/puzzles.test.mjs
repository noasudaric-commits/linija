import assert from 'node:assert/strict'
import test from 'node:test'
import { angleName, difficulty, nextScore, openingAngle, readScore, toPuzzle } from '../src/puzzles.ts'

test('Lichess puzzle starts after the last game move', () => {
  const p = toPuzzle({ game: { pgn: 'e4 e5 Bc4 Nc6 Qh5 Nf6' }, puzzle: { rating: 600, solution: ['h5f7'], themes: ['mateIn1'] } })
  assert.equal(p.fen.split(' ')[1], 'w')
  assert.deepEqual([p.best, p.line, p.last, p.rating], ['h5f7', [], 'g8f6', 600])
  // Računanje kreće dva poteza ranije, prije Qh5.
  assert.deepEqual(p.trail.slice(-2).map((t) => t.move), ['d1h5', 'g8f6'])
  assert.equal(p.trail.at(-2).fen.split(' ')[1], 'w')
})

test('rating follows results, own mistakes only move the counters', () => {
  const start = readScore({ getItem: () => 'oštećeno' })
  const up = nextScore(start, true, 1500)
  assert.deepEqual(up, { rating: 1524, solved: 1, failed: 0, streak: 1 })
  assert.equal(nextScore(up, false, 1524).rating, 1500)
  assert.equal(nextScore(up, false, 1524).streak, 0)
  assert.equal(nextScore(start, true).rating, 1500)
  assert.equal(angleName('Kings_Gambit_Accepted'), 'Primljeni kraljev gambit')
  assert.equal(angleName('Van_Geet_Opening'), 'Van Geet Opening')
  assert.equal(difficulty(900), 'easiest')
  assert.equal(openingAngle("Queen's Gambit Declined"), 'Queens_Gambit_Declined')
})
