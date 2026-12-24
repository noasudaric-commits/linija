import assert from 'node:assert/strict'
import test from 'node:test'
import { addRepertoire, addStarter, removeRepertoire, renameRepertoire, repertoiresOf, selectRepertoire } from '../src/library.ts'
import { emptyWorkspace, parseWorkspace, serializeWorkspace } from '../src/repertoireStorage.ts'

const names = (ws, side = 'w') => repertoiresOf(ws, side).map((r) => r.name)

test('named repertoires can be added, switched, renamed and removed without losing moves', () => {
  let ws = emptyWorkspace()
  ws.repertoires.w = { history: ['e4'], variations: { e4: {} } }
  ws = addRepertoire(ws, 'w', 'Damin gambit')
  assert.deepEqual(names(ws), ['Damin gambit', 'Glavni repertoar'])
  assert.deepEqual(ws.repertoires.w.variations, {})
  ws = selectRepertoire(renameRepertoire(ws, 'w', 'd4'), 'w', 1)
  assert.deepEqual(names(ws), ['Glavni repertoar', 'd4'])
  assert.deepEqual(ws.repertoires.w.variations, { e4: {} })
  assert.deepEqual(names(ws, 'b'), ['Glavni repertoar'])
  assert.deepEqual(parseWorkspace(serializeWorkspace(ws)), ws)
  ws = removeRepertoire(selectRepertoire(ws, 'w', 1), 'w')
  assert.deepEqual(names(ws), ['Glavni repertoar'])
  assert.deepEqual(ws.repertoires.w.variations, { e4: {} })
  assert.equal(removeRepertoire(ws, 'w'), ws)
  // Brisanje novog repertoara vraća na onaj koji je bio otvoren.
  const open = selectRepertoire(addRepertoire(ws, 'w', 'A'), 'w', 1)
  assert.equal(names(removeRepertoire(addRepertoire(open, 'w', 'B'), 'w'))[0], 'Glavni repertoar')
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
  assert.deepEqual(names(second, 'b'), ['Glavni repertoar'])
})
