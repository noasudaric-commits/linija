import assert from 'node:assert/strict'
import test from 'node:test'
import { coverage } from '../src/explorer.ts'
import { summarize } from '../src/summary.ts'

test('coverage is weighted by how often a reply is played', () => {
  const r = (n) => ({ white: n, draws: 0, black: 0 })
  assert.equal(coverage({ ...r(100), moves: [{ san: 'e5', ...r(60) }, { san: 'c5', ...r(40) }] }, ['e5']), 60)
})

test('own results are counted by colour and opening', () => {
  const pgn = '[Event "a"]\n[White "ja"]\n[Black "x"]\n[Result "1-0"]\n\n1. e4 c5 1-0\n\n[Event "b"]\n[White "x"]\n[Black "Ja"]\n[Result "1/2-1/2"]\n\n1. e4 c5 1/2-1/2\n'
  assert.deepEqual(summarize(pgn, 'ja').map((s) => [s.name, s.n, s.wins, s.draws]), [['Total', 2, 1, 1], ['As White', 1, 1, 0], ['As Black', 1, 0, 1], ['Sicilian Defense (white)', 1, 1, 0], ['Sicilian Defense (black)', 1, 0, 1]])
})

test('progress counts only your positions', async () => {
  const { progress } = await import('../src/schedule.ts')
  const tree = { e4: { e5: { Nf3: {} } } }
  assert.deepEqual(progress(tree, [], 'w', { 'w ': { step: 1, due: 10 } }, 0), { total: 2, learned: 1, due: 1 })
  assert.deepEqual(progress(tree, [], 'b', {}, 0), { total: 1, learned: 0, due: 1 })
})
