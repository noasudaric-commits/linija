import assert from 'node:assert/strict'
import test from 'node:test'
import { isMe, readMe, saveMe } from '../src/me.ts'

function memory(data = {}) { return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v } } }

test('only confirmed names and the connected account are followed', () => {
  const store = memory({ 'linija:player': '{"user":"Magnus","site":"Chess.com"}' })
  assert.deepEqual(readMe(store), [])
  assert.deepEqual(saveMe(store, 'magnus ', true), [{ user: 'magnus', site: 'Chess.com' }])
  assert.equal(isMe(readMe(store), 'MAGNUS'), true)
  assert.equal(isMe(readMe(store), 'hikaru'), false)
  assert.deepEqual(saveMe(store, 'Magnus', false), [])
  assert.deepEqual(readMe(memory({ 'linija:account': 'Igrac', 'linija:me': 'oštećeno' })), [{ user: 'Igrac', site: 'Lichess' }])
})
