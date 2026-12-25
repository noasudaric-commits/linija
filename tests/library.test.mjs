import assert from 'node:assert/strict'
import test from 'node:test'
import { addRepertoire, addStarter, isBlank, removeRepertoire, renameRepertoire, repertoiresOf, selectRepertoire } from '../src/library.ts'
import { emptyWorkspace, parseWorkspace, serializeWorkspace } from '../src/repertoireStorage.ts'

const names = (ws, side = 'w') => repertoiresOf(ws, side).map((r) => r.name)

test('named repertoires can be added, switched, renamed and removed without losing moves', () => {
  let ws = emptyWorkspace()
  ws.repertoires.w = { history: ['e4'], variations: { e4: {} } }
  ws = addRepertoire(ws, 'w', 'Damin gambit')
  assert.deepEqual(names(ws), ['Damin gambit', 'Main repertoire'])
  assert.deepEqual(ws.repertoires.w.variations, {})
  ws = selectRepertoire(renameRepertoire(ws, 'w', 'd4'), 'w', 1)
  assert.deepEqual(names(ws), ['Main repertoire', 'd4'])
  assert.deepEqual(ws.repertoires.w.variations, { e4: {} })
  assert.deepEqual(names(ws, 'b'), ['Main repertoire'])
  assert.deepEqual(parseWorkspace(serializeWorkspace(ws)), ws)
  ws = removeRepertoire(selectRepertoire(ws, 'w', 1), 'w')
  assert.deepEqual(names(ws), ['Main repertoire'])
  assert.deepEqual(ws.repertoires.w.variations, { e4: {} })
  assert.deepEqual(removeRepertoire(ws, 'w').repertoires.w.variations, {})
  // Brisanje novog repertoara vraća na onaj koji je bio otvoren.
  const open = selectRepertoire(addRepertoire(ws, 'w', 'A'), 'w', 1)
  assert.equal(names(removeRepertoire(addRepertoire(open, 'w', 'B'), 'w'))[0], 'Main repertoire')
})

test('damaged parked repertoires are rejected instead of silently dropped', () => {
  for (const others of [{}, [{ name: 'x', side: 'w' }], [{ name: 'x', side: 'z', repertoire: {} }]]) {
    assert.throws(() => parseWorkspace(JSON.stringify({ version: 2, ...emptyWorkspace(), others })))
  }
})

test('a ready repertoire fills an empty one or arrives as a separate one', () => {
  const first = addStarter(emptyWorkspace(), 'w', 'Talijanska', { e4: {} })
  assert.deepEqual(names(first), ['Talijanska'])
  const second = addStarter(first, 'w', 'Talijanska', { d4: {} })
  assert.deepEqual(names(second), ['Talijanska (2)', 'Talijanska'])
  assert.deepEqual(repertoiresOf(second, 'w').map((r) => Object.keys(r.repertoire.variations)), [['d4'], ['e4']])
  assert.deepEqual(names(second, 'b'), ['Main repertoire'])
})

test('the first created repertoire takes the blank slot and the last deleted one leaves it blank', () => {
  let ws = addRepertoire(emptyWorkspace(), 'b', 'Caro')
  assert.deepEqual(names(ws, 'b'), ['Caro'])
  assert.equal(ws.activeSide, 'b')
  ws = addRepertoire(ws, 'b', 'French')
  assert.deepEqual(names(ws, 'b'), ['French', 'Caro'])
  ws = removeRepertoire(removeRepertoire(ws, 'b'), 'b')
  assert.equal(isBlank(ws, 'b'), true)
  assert.deepEqual(parseWorkspace(serializeWorkspace(ws)), ws)
})

test('names saved by the Croatian version are kept and selecting still finds the right repertoire', () => {
  const ws = { ...emptyWorkspace(), names: { w: 'A' }, others: [{ name: 'Glavni repertoar', side: 'w', repertoire: { history: [], variations: { e4: {} } } }] }
  ws.repertoires.w.variations = { d4: {} }
  const next = selectRepertoire(ws, 'w', 1)
  assert.deepEqual(names(next), ['Main repertoire', 'A'])
  assert.deepEqual(next.repertoires.w.variations, { e4: {} })
  assert.equal(next.others.length, 1)
})
