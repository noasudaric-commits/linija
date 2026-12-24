import assert from 'node:assert/strict'
import test from 'node:test'
import { backupDue, parseExtras, readExtras } from '../src/backup.ts'
import { rescueCopy } from '../src/schedule.ts'
import { emptyWorkspace, parseWorkspace, serializeWorkspace } from '../src/repertoireStorage.ts'

const puzzle = { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', best: 'e2e4', played: 'a3' }
const score = { rating: 1620, solved: 8, failed: 2, streak: 3 }
const streak = { day: 'Thu Dec 24 2026', days: 3, lines: 12 }

const lesson = { day: 'Thu Dec 24 2026', puzzles: [{ ...puzzle, line: ['e7e5', 'g1f3'], trail: [{ fen: puzzle.fen, move: 'e2e4' }] }], done: 0 }

test('puzzles and streak survive a backup round trip', () => {
  const data = { 'linija:puzzles': JSON.stringify([puzzle]), 'linija:streak': JSON.stringify(streak), 'linija:puzzle-score': JSON.stringify(score), 'linija:lesson': JSON.stringify(lesson) }
  const extras = readExtras({ getItem: (key) => data[key] ?? null })
  const copy = rescueCopy(serializeWorkspace(emptyWorkspace()), extras)
  assert.deepEqual(parseWorkspace(copy), emptyWorkspace())
  assert.deepEqual(parseExtras(copy), { puzzles: [puzzle], streak, score, lesson })
})

test('old backups and damaged values bring nothing to overwrite', () => {
  assert.deepEqual(parseExtras(serializeWorkspace(emptyWorkspace())), {})
  assert.deepEqual(readExtras({ getItem: () => 'oštećeno' }), {})
  assert.deepEqual(parseExtras(JSON.stringify({ puzzles: [puzzle, { ...puzzle, fen: 'x' }], streak: { days: 1 } })), {})
  assert.deepEqual(parseExtras(JSON.stringify({ puzzles: [null] })), {})
  assert.deepEqual(parseExtras(JSON.stringify({ lesson: { ...lesson, puzzles: [{ ...puzzle, line: ['bilo što'] }] } })), {})
})

test('backup reminder waits until there is something to lose', () => {
  const day = 86_400_000
  assert.equal(backupDue(3, 0, 100 * day), false)
  assert.equal(backupDue(10, 0, 100 * day), true)
  assert.equal(backupDue(10, 90 * day, 100 * day), false)
})
