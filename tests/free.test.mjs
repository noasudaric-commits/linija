import assert from 'node:assert/strict'
import test from 'node:test'
import { emptyFen, erase, freeKey, newFree, place, problem, readFree, shift, withTurn } from '../src/free.ts'

const start = newFree().fen
const read = (value) => readFree({ getItem: (key) => (key === freeKey ? value : null) })

test('pieces are placed, moved and removed, with one king per side', () => {
  let fen = place(place(emptyFen, 'e1', 'wk'), 'e8', 'bk')
  assert.equal(problem(fen), '')
  fen = place(fen, 'd4', 'wk')
  assert.equal(fen, '4k3/8/8/8/3K4/8/8/8 w - - 0 1')
  fen = shift(place(fen, 'a2', 'bq'), 'a2', 'd4')
  assert.equal(fen, '4k3/8/8/8/3q4/8/8/8 w - - 0 1')
  assert.match(problem(fen), /king/)
  assert.equal(erase(fen, 'd4'), '4k3/8/8/8/8/8/8/8 w - - 0 1')
  assert.equal(shift(start, 'e2', 'e2'), start)
})

test('castling follows the king and rooks', () => {
  assert.equal(erase(start, 'h1').split(' ')[2], 'Qkq')
  assert.equal(shift(start, 'e8', 'e5').split(' ')[2], 'KQ')
})

test('impossible positions are explained', () => {
  assert.match(problem(place(start, 'a1', 'bp')), /Pawns/)
  assert.match(problem(place(start, 'e4', 'wq')), /16/)
  const check = '4k3/8/8/8/8/8/4R3/4K3 w - - 0 1'
  assert.match(problem(check), /Black is in check/)
  assert.equal(problem(withTurn(check, 'b')), '')
  assert.notEqual(problem('4k3/4K3/8/8/8/8/8/8 w - - 0 1'), '')
})

test('the saved board survives, damaged data gives a new one', () => {
  const saved = { fen: '4k3/8/8/8/8/8/4P3/4K3 b - - 0 1', path: ['Kd7', 'e4'], at: 1 }
  assert.deepEqual(read(JSON.stringify(saved)), saved)
  for (const bad of [null, '{', '{"fen":"x"}', JSON.stringify({ ...saved, path: ['Qh5'] })]) assert.deepEqual(read(bad), newFree())
})
