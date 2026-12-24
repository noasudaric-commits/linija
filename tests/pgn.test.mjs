import assert from 'node:assert/strict'
import test from 'node:test'
import { exportPgn, importPgn } from '../src/pgn.ts'

const empty = { history: [], variations: {} }

test('imports variations and comments, then exports the same tree', () => {
  const { repertoire, failed } = importPgn(empty, '[Event "x"]\n\n{uvod} 1.e4! e5 (1... c5 {Sicilijanka} 2. Nf3 (2. c3 d5) 2... d6) 2. Nf3 $1 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. 0-0 *\n')
  assert.equal(failed, 0)
  assert.deepEqual(Object.keys(repertoire.variations.e4), ['e5', 'c5'])
  assert.deepEqual(Object.keys(repertoire.variations.e4.c5), ['Nf3', 'c3'])
  assert.equal(repertoire.notes['e4 c5'], 'Sicilijanka')
  assert.deepEqual(importPgn(empty, exportPgn(repertoire)).repertoire, repertoire)
})

test('an illegal move is reported and earlier moves are kept', () => {
  const { repertoire, failed } = importPgn(empty, '1. d4 d5 2. Ke5')
  assert.equal(failed, 1)
  assert.deepEqual(repertoire.variations, { d4: { d5: {} } })
})
