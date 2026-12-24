import assert from 'node:assert/strict'
import test from 'node:test'
import { analyseCoverage } from '../src/coverage.ts'

const r = (white) => ({ white, draws: 0, black: 0 })

test('completion drops by the share of unanswered replies and ranks gaps', () => {
  const stats = { '': null, e4: { ...r(100), moves: [{ san: 'e5', ...r(60) }, { san: 'c5', ...r(30) }, { san: 'a6', ...r(0.5) }] }, 'e4 e5 Nf3': { ...r(10), moves: [{ san: 'Nc6', ...r(8) }] } }
  const found = analyseCoverage({ e4: { e5: { Nf3: {} } } }, 'w', (p) => stats[p.join(' ')], 100)
  assert.deepEqual(found.gaps.map((g) => g.reply), ['Nc6', 'c5'])
  assert.equal(found.unknown, 0)
  assert.ok(Math.abs(found.done - (1 - 0.3 - 0.6 * 0.8)) < 1e-9)
})

test('lists exactly the positions whose statistics are missing, ends of lines included', () => {
  const stats = { e4: { ...r(100), moves: [{ san: 'e5', ...r(60) }] } }
  const tree = { e4: { e5: { Nf3: {} } } }
  assert.deepEqual(analyseCoverage(tree, 'w', (p) => stats[p.join(' ')], 100).missing, [['e4', 'e5', 'Nf3']])
  stats['e4 e5 Nf3'] = { ...r(0), moves: [] }
  const full = analyseCoverage(tree, 'w', (p) => stats[p.join(' ')], 100)
  assert.deepEqual([full.unknown, full.done], [0, 1])
})
