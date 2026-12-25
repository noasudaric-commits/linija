import assert from 'node:assert/strict'
import test from 'node:test'
import { small } from '../src/explorer.ts'
import { shares } from '../src/shares.ts'

test('results are real game shares that add up to 100', () => {
  assert.deepEqual(shares({ white: 1, draws: 1, black: 1 }), [34, 33, 33])
  assert.deepEqual(shares({ white: 480, draws: 70, black: 450 }), [48, 7, 45])
  assert.deepEqual(shares({ white: 2, draws: 0, black: 0 }), [100, 0, 0])
  assert.deepEqual(shares({ white: 0, draws: 0, black: 0 }), [0, 0, 0])
  for (let i = 0; i < 200; i++) assert.equal(shares({ white: i * 7 + 1, draws: (i * 13) % 50, black: (i * 31) % 97 }).reduce((a, b) => a + b), 100)
  assert.deepEqual([small({ white: 50, draws: 10, black: 39 }), small({ white: 50, draws: 10, black: 40 })], [true, false])
})
