import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyWorkspace, readWorkspace, saveWorkspace } from '../src/repertoireStorage.ts'

function memoryStorage(initial) {
  const data = new Map(initial ? [['sah-app:repertoire', initial]] : [])
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  }
}

test('existing repertoire becomes White without changing stored data during loading', () => {
  const old = JSON.stringify({
    version: 1,
    history: ['e4', 'e5'],
    variations: { e4: { e5: { Nf3: {} }, c5: {} } },
  })
  const storage = memoryStorage(old)
  const workspace = readWorkspace(storage)
  assert.equal(workspace.activeSide, 'w')
  assert.deepEqual(workspace.repertoires.w.history, ['e4', 'e5'])
  assert.deepEqual(Object.keys(workspace.repertoires.w.variations.e4), ['e5', 'c5'])
  assert.deepEqual(workspace.repertoires.b, { history: [], variations: {} })
  assert.equal(storage.getItem('sah-app:repertoire'), old)
  saveWorkspace(storage, workspace)
  assert.deepEqual(readWorkspace(storage), workspace)
})

test('both sides retain independent variations, navigation and active side after reload', () => {
  const storage = memoryStorage()
  const workspace = emptyWorkspace()
  workspace.repertoires.w = { history: ['e4'], variations: { e4: { e5: {} } } }
  workspace.repertoires.b = { history: ['d4', 'f5'], variations: { d4: { f5: {} } } }
  workspace.activeSide = 'b'
  saveWorkspace(storage, workspace)
  assert.deepEqual(readWorkspace(storage), workspace)
  workspace.activeSide = 'w'
  saveWorkspace(storage, workspace)
  assert.deepEqual(readWorkspace(storage), workspace)
})

test('invalid saved Black repertoire is reported and leaves stored data available for recovery', () => {
  const workspace = emptyWorkspace()
  workspace.repertoires.b = { history: [], variations: { e8: {} } }
  const raw = JSON.stringify({ version: 2, ...workspace })
  const storage = memoryStorage(raw)
  assert.throws(() => readWorkspace(storage))
  assert.equal(storage.getItem('sah-app:repertoire'), raw)
})

test('write failure is reported to caller', () => {
  assert.throws(
    () => saveWorkspace({ setItem() { throw new Error('Storage full') } }, emptyWorkspace()),
    /Storage full/,
  )
})

