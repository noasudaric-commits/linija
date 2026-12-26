import assert from 'node:assert/strict'
import test from 'node:test'
import { openingLines, openingStarts } from '../src/lines.ts'

test('groups finished lines by opening name', () => {
  const found = openingLines({ e4: { c5: { Nf3: {} }, e5: { Nf3: { Nc6: { d4: {} } } } } })
  assert.deepEqual(found.map((o) => [o.name, o.lines.map((l) => l.text)]), [['Sicilian Defense', ['1.e4 c5 2.Nf3']], ['Scotch Game', ['1.e4 e5 2.Nf3 Nc6 3.d4']]])
})

test('an opening reached by different first moves gets one start per move order, never the whole tree', () => {
  const tree = { c4: { Nf6: { Nc3: {} } }, Nf3: { Nf6: { c4: {} } }, e4: { c5: {} } }
  const english = openingStarts(tree).filter((o) => o.name === 'English Opening').map((o) => o.prefix.join(' ')).sort()
  assert.deepEqual(english, ['Nf3 Nf6 c4', 'c4'])
})
