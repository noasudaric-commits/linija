import assert from 'node:assert/strict'
import test from 'node:test'
import { removeMove, countMoves } from '../src/variations.ts'
import { emptyWorkspace, parseWorkspace, serializeWorkspace } from '../src/repertoireStorage.ts'

const tree = { e4: { e5: { Nf3: {} }, c5: {} }, d4: {} }

test('removing a move drops its branch only and leaves the original intact', () => {
  assert.deepEqual(removeMove(tree, ['e4', 'e5']), { e4: { c5: {} }, d4: {} })
  assert.deepEqual(removeMove(tree, ['d4']), { e4: tree.e4 })
  assert.deepEqual(Object.keys(tree.e4), ['e5', 'c5'])
  assert.equal(removeMove(tree, []), tree)
})

test('counts every move in a branch', () => {
  assert.equal(countMoves(tree), 5)
  assert.equal(countMoves({}), 0)
})

test('backup round trip restores both sides', () => {
  const workspace = emptyWorkspace()
  workspace.repertoires.w = { history: ['e4'], variations: tree }
  assert.deepEqual(parseWorkspace(serializeWorkspace(workspace)), workspace)
})

test('broken or foreign backup files are rejected', () => {
  for (const raw of ['', 'abc', '[]', '{"version":9}']) assert.throws(() => parseWorkspace(raw))
})

test('comments and chapters survive a backup round trip', () => {
  const workspace = emptyWorkspace()
  workspace.repertoires.w = { history: [], variations: tree, notes: { 'e4 e5': 'plan' }, chapters: [{ name: 'Scotch', path: ['e4'] }] }
  assert.deepEqual(parseWorkspace(serializeWorkspace(workspace)), workspace)
})
