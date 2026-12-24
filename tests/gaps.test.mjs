import assert from 'node:assert/strict'
import test from 'node:test'
import { positions } from '../src/gaps.ts'

test('lists unanswered lines and opponent choices', () => {
  const tree = { e4: { e5: {}, c5: { Nf3: {} } } }
  assert.deepEqual(positions(tree, 'w').map((p) => [p.path.join(' '), p.open]), [['e4', false], ['e4 e5', true]])
})
