import assert from 'node:assert/strict'
import test from 'node:test'
import { beforeMove, fromMate, isMate, scoreText, showScore } from '../src/score.ts'
import { byLoss, expected } from '../src/gamereview.ts'
import { reason } from '../src/candidates.ts'
import { Chess } from 'chess.js'

test('mate shows the number of moves, and a faster mate is better', () => {
  assert.deepEqual([fromMate(1), fromMate(4), fromMate(-3)].map(showScore), ['M1', 'M4', 'M3'])
  assert.deepEqual([fromMate(4), fromMate(-4)].map(scoreText), ['White mates in 4', 'Black mates in 4'])
  assert.ok(fromMate(1) > fromMate(4) && fromMate(4) > 9000 && fromMate(-1) < fromMate(-4))
  assert.deepEqual([20000, -20000, 42, -130, 0].map(showScore), ['1-0', '0-1', '+0.4', '−1.3', '0.0'])
  assert.equal(isMate(fromMate(-9)), true)
})

test('a move that leads to mate in three is itself mate in four', () => {
  // Nakon mojeg poteza protivnik dobiva mat za tri; prije poteza to je mat u četiri.
  assert.equal(showScore(beforeMove(fromMate(-3))), 'M4')
  assert.equal(beforeMove(fromMate(3)), fromMate(-3))
  assert.equal(beforeMove(35), -35)
})

test('slower mates stay winning and missed mates are named', () => {
  assert.equal(byLoss(expected(fromMate(2)) - expected(fromMate(6))), 'best')
  const fen = new Chess().fen()
  const rows = [{ san: 'e4', cp: fromMate(2) }, { san: 'd4', cp: fromMate(5) }, { san: 'a3', cp: 50 }]
  assert.match(reason(fen, rows[1], rows), /also forces mate/)
  assert.match(reason(fen, rows[2], rows), /misses a forced mate/)
})
