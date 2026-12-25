import assert from 'node:assert/strict'
import test from 'node:test'
import { analyseCoverage, branches } from '../src/coverage.ts'
import { nextPersonal, personalSources, schedule } from '../src/personal.ts'

const day = 86_400_000
const p = (fen, extra = {}) => ({ fen, best: 'e2e4', played: 'a3', ...extra })
const phase = { n: 0, loss: 0 }
const stat = { v: 2, id: '1', user: 'ja', day: '2026.12.24', color: 'w', opening: 'Italian Game', score: 1, phases: { opening: phase, middlegame: phase, endgame: phase }, kinds: { missedFork: 3, other: 9 } }

test('missed puzzles return at growing intervals and then leave', () => {
  let list = schedule({}, p('x'), false, 0)
  assert.equal(list.x.due, day)
  assert.deepEqual(schedule(list, p('x'), true, 10), list)
  list = schedule(list, p('x'), true, day)
  assert.deepEqual([list.x.step, list.x.due], [1, 4 * day])
  list = schedule(schedule(list, p('x'), true, 4 * day), p('x'), true, 11 * day)
  assert.equal(list.x.step, 3)
  assert.deepEqual(schedule(list, p('x'), true, 100 * day), {})
  assert.deepEqual(schedule({}, p('y'), true, 0), {})
})

test('personal stream mixes own mistakes, openings and weak themes and says why', async () => {
  const sources = personalSources([p('own1'), p('own2')], [stat], ['Sicilian Defense'])
  assert.deepEqual(sources.openings.map((o) => o.angle), ['Italian_Game', 'Sicilian_Defense'])
  assert.deepEqual(sources.themes.map((t) => t.angle), ['fork'])
  const load = async (angle) => p(angle, { rating: 1500 })
  const pick = (turn, retries = {}, seen = []) => nextPersonal(sources, retries, seen, turn, load, day)
  assert.deepEqual((await Promise.all([0, 1, 2, 4].map((t) => pick(t)))).map((x) => x.fen), ['own1', 'Italian_Game', 'fork', 'Sicilian_Defense'])
  assert.equal((await pick(0, {}, ['own1'])).fen, 'own2')
  assert.match((await pick(2)).why, /Missed fork: 3 times in your games/)
  const back = await pick(1, { z: { puzzle: p('z'), step: 0, due: 5 } })
  assert.equal(back.fen, 'z')
  assert.match(back.why, /missed this one before/)
})

test('without sources there is nothing, and a network failure is reported', async () => {
  const empty = personalSources([], [], [])
  assert.equal(await nextPersonal(empty, {}, [], 0, async () => undefined, 0), null)
  await assert.rejects(nextPersonal(personalSources([], [], ['Italian Game']), {}, [], 0, async () => { throw new Error('nema mreže') }, 0), /nema mreže/)
})

test('a branch is finished only without gaps and unknown positions', () => {
  const r = (white) => ({ white, draws: 0, black: 0 })
  const stats = { e4: { ...r(100), moves: [{ san: 'e5', ...r(60) }, { san: 'c5', ...r(40) }] }, 'e4 e5 Nf3': { ...r(60), moves: [{ san: 'Nc6', ...r(50) }] }, 'e4 c5 Nf3': { ...r(0), moves: [] } }
  const tree = { e4: { e5: { Nf3: {} }, c5: { Nf3: {} }, e6: { d4: {} } } }
  const report = analyseCoverage(tree, 'w', (path) => stats[path.join(' ')], 100)
  assert.deepEqual(branches(tree, 'w', report).map((b) => [b.path[1], b.gaps, b.missing]), [['e5', 1, 0], ['c5', 0, 0], ['e6', 0, 0]])
})
