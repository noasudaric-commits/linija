import assert from 'node:assert/strict'
import test from 'node:test'
import { transpositions } from '../src/transpose.ts'
import { parseCards, readCards, rescueCopy } from '../src/schedule.ts'
import { hasPath } from '../src/variations.ts'

test('finds the same position reached by another move order', () => {
  const tree = { d4: { Nf6: { c4: {} } }, c4: { Nf6: { d4: {} } } }
  assert.deepEqual(transpositions(tree, ['d4', 'Nf6', 'c4']), [['c4', 'Nf6', 'd4']])
  assert.deepEqual(transpositions(tree, []), [])
})

test('missing paths and broken progress are rejected', () => {
  assert.equal(hasPath({ e4: { c5: {} } }, ['e4', 'e5']), false)
  assert.equal(parseCards('{}'), null)
  assert.equal(parseCards('{"training":{"a":{"step":"x"}}}'), null)
  assert.deepEqual(parseCards('{"training":{"a":{"step":1,"due":2}}}'), { a: { step: 1, due: 2 } })
})

test('damaged progress falls back to empty and a rescue copy keeps what it can', () => {
  const saved = (raw) => ({ getItem: () => raw })
  for (const raw of [null, 'null', 'abc', '[]']) assert.deepEqual(readCards(saved(raw)), {})
  assert.deepEqual(readCards(saved('{"a":{"step":1,"due":2}}')), { a: { step: 1, due: 2 } })
  assert.equal(rescueCopy('{oštećeno', {}), '{oštećeno')
  assert.deepEqual(JSON.parse(rescueCopy('{"version":2}', { training: { a: { step: 1, due: 2 } } })), { version: 2, training: { a: { step: 1, due: 2 } } })
})
