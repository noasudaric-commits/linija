import assert from 'node:assert/strict'
import test from 'node:test'
import { isMe, linkMe, readMe } from '../src/me.ts'

function memory(data = {}) { return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = v } } }

test('one linked name per site is followed, together with the signed-in account', () => {
  const store = memory()
  assert.deepEqual(readMe(store), [])
  linkMe(store, 'Chess.com', ' magnus ')
  linkMe(store, 'Lichess', 'first')
  assert.deepEqual(linkMe(store, 'Lichess', 'second'), [{ user: 'magnus', site: 'Chess.com' }, { user: 'second', site: 'Lichess' }])
  assert.equal(isMe(readMe(store), 'MAGNUS'), true)
  assert.equal(isMe(readMe(store), 'hikaru'), false)
  assert.deepEqual(linkMe(store, 'Chess.com', ''), [{ user: 'second', site: 'Lichess' }])
  assert.deepEqual(readMe(memory({ 'linija:account': 'Igrac', 'linija:me': 'damaged' })), [{ user: 'Igrac', site: 'Lichess' }])
})
