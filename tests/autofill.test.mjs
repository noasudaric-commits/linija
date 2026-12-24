import assert from 'node:assert/strict'
import test from 'node:test'
import { autofill, estimateMoves, reachOf } from '../src/autofill.ts'

const r = (white) => ({ white, draws: 0, black: 0 })
const db = {
  '': { ...r(100), moves: [{ san: 'e4', ...r(60) }, { san: 'd4', ...r(40) }] },
  e4: { ...r(100), moves: [{ san: 'e5', ...r(70) }, { san: 'c5', ...r(30) }] },
  'e4 e5 Nf3': { ...r(70), moves: [{ san: 'Nc6', ...r(70) }] },
}
const run = async (options) => {
  const known = {}
  return autofill({
    goal: 10, max: 50, maxPly: 4, known: (p) => known[p.join(' ')], load: async (p) => { known[p.join(' ')] = db[p.join(' ')] ?? { ...r(0), moves: [] } },
    choose: async (p) => ({ 'e4 e5': 'Nf3', 'e4 c5': 'Nf3', e4: 'e5', d4: 'd5' })[p.join(' ')], progress() {}, stopped: () => false, ...options,
  })
}

test('fills the most frequent gaps first and never touches existing moves', async () => {
  const own = { e4: { e5: { Bc4: {} } }, c4: {} }
  const copy = structuredClone(own)
  const { steps, variations, complete } = await run({ variations: own, side: 'w' })
  assert.deepEqual(own, copy)
  assert.deepEqual(steps.map((s) => [s.reply, s.answer]), [['c5', 'Nf3']])
  assert.deepEqual(variations, { e4: { e5: { Bc4: {} }, c5: { Nf3: {} } }, c4: {} })
  assert.equal(complete, true)
})

test('builds a black repertoire from nothing, respects the limit and stops on request', async () => {
  const full = await run({ variations: {}, side: 'b' })
  assert.deepEqual(full.variations, { e4: { e5: {} }, d4: { d5: {} } })
  assert.equal((await run({ variations: {}, side: 'b', max: 1 })).steps.length, 1)
  assert.equal((await run({ variations: {}, side: 'b', stopped: () => true })).steps.length, 0)
  assert.equal((await run({ variations: {}, side: 'w' })).steps.length, 0)
})

test('estimate grows with the goal and needs known frequencies', () => {
  const known = (p) => db[p.join(' ')]
  assert.equal(reachOf(['e4', 'e5', 'Nf3', 'Nc6'], 'w', known), 0.7)
  assert.equal(reachOf(['d4', 'd5'], 'w', known), undefined)
  assert.equal(estimateMoves(db.e4, 1, 2), 2)
  assert.ok(estimateMoves(db.e4, 1, 100) > estimateMoves(db.e4, 1, 10))
  assert.equal(estimateMoves({ ...r(0), moves: [] }, 1, 100), 0)
})
