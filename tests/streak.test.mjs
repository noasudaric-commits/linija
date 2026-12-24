import assert from 'node:assert/strict'
import test from 'node:test'
import { nextStreak } from '../src/streak.ts'

test('streak grows on consecutive days and resets after a gap', () => {
  const a = nextStreak(null, new Date(2027, 0, 1))
  const b = nextStreak(a, new Date(2027, 0, 2))
  assert.deepEqual([b.days, b.lines, nextStreak(b, new Date(2027, 0, 2)).days, nextStreak(b, new Date(2027, 0, 5)).days], [2, 2, 2, 1])
})
