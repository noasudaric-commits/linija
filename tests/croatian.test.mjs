import assert from 'node:assert/strict'
import test from 'node:test'
import { croatian, plural } from '../src/croatian.ts'

test('known names are translated and unknown ones stay as they are', () => {
  assert.equal(croatian('Sicilian Defense: Najdorf Variation, English Attack'), 'Sicilijanska obrana: varijanta Najdorf, English Attack')
  assert.equal(croatian("Van't Kruijs Opening"), "Van't Kruijs Opening")
  assert.equal(croatian(''), '')
})

test('nouns follow the number', () => {
  assert.deepEqual([1, 2, 5, 11, 12, 21, 24, 111].map((n) => plural(n, 'a', 'b', 'c')), ['1 a', '2 b', '5 c', '11 c', '12 c', '21 a', '24 b', '111 c'])
})
