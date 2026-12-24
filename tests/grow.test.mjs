import assert from 'node:assert/strict'
import test from 'node:test'
import { missingReplies } from '../src/grow.ts'

const r = (white) => ({ white, draws: 0, black: 0 })

test('suggests only frequent replies that have no answer', () => {
  const stats = { ...r(100), moves: [{ san: 'e5', ...r(50) }, { san: 'c5', ...r(30) }, { san: 'e6', ...r(15) }, { san: 'a6', ...r(5) }] }
  const tree = { e4: { e5: { Nf3: {} }, e6: {} } }
  const found = missingReplies(tree, 'w', (path) => (path.join(' ') === 'e4' ? stats : undefined))
  assert.deepEqual(found.map((c) => c.reply), ['c5', 'e6'])
})
