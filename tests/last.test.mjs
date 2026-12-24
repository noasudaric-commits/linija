import assert from 'node:assert/strict'
import test from 'node:test'
import { lastLesson, repeated } from '../src/last.ts'

test('lesson comes from the newest own game and its costliest mistake, once', () => {
  const g = (id, user, day, time) => ({ id, user, day, time })
  const stats = [g('a', 'ja', '2026.12.24', '10:00:00'), g('b', 'ja', '2026.12.24', '18:00:00'), g('c', 'drugi', '2026.12.25', '')]
  const me = [{ user: 'Ja', site: 'Lichess' }]
  const puzzles = [{ game: 'b', fen: '1', loss: 200 }, { game: 'b', fen: '2', loss: 500 }, { game: 'c', fen: '3', loss: 900 }]
  assert.deepEqual([lastLesson(stats, me, puzzles, null).game.id, lastLesson(stats, me, puzzles, null).puzzle.fen], ['b', '2'])
  assert.equal(lastLesson(stats, me, [], null).puzzle, null)
  assert.equal(lastLesson(stats, me, puzzles, 'b'), null)
  assert.equal(lastLesson(stats, [], puzzles, null), null)
})

test('a repeated mistake needs three of the last ten own games', () => {
  const me = [{ user: 'ja', site: 'Lichess' }]
  const g = (i, kinds, user = 'ja') => ({ id: String(i), user, day: `2026.12.${10 + i}`, kinds })
  const last = g(12, { hanging: 2, other: 5 })
  const old = [g(1, { hanging: 1 }), g(8, { hanging: 1, other: 1 }), ...[2, 3, 4, 5, 6, 7, 9, 10].map((i) => g(i, { other: 1 })), g(11, { hanging: 1 }, 'drugi')]
  assert.equal(repeated([last, ...old], me, last), null)
  assert.deepEqual(repeated([last, ...old, g(11, { hanging: 1 })], me, last), { kind: 'hanging', n: 3, of: 10 })
})
