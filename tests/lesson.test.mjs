import assert from 'node:assert/strict'
import test from 'node:test'
import { costly } from '../src/games.ts'
import { buildLesson, readLesson } from '../src/lesson.ts'
import { suggest } from '../src/candidates.ts'
import { defaultFilter, filterText, readFilter } from '../src/explorer.ts'

const p = (fen) => ({ fen, best: 'e2e4', played: '' })
const list = (name, n) => Array.from({ length: n }, (_, i) => p(name + i))
const today = new Date(2026, 11, 24)

test('daily lesson mixes own mistakes with openings and survives a failing source', async () => {
  const load = async (angle) => { if (angle === 'A') throw new Error('nema'); return list(angle, 15) }
  const lesson = await buildLesson(list('own', 8), ['A', 'B'], load, today)
  assert.equal(lesson.puzzles.length, 10)
  assert.equal(new Set(lesson.puzzles.map((x) => x.fen)).size, 10)
  assert.equal(lesson.puzzles.filter((x) => x.fen.startsWith('own')).length, 5)
  await assert.rejects(buildLesson([], [], async () => { throw new Error('nema mreže') }, today), /nema mreže/)
  const storage = { getItem: () => JSON.stringify(lesson) }
  assert.deepEqual(readLesson(storage, today), lesson)
  assert.equal(readLesson(storage, new Date(2026, 11, 25)), null)
  assert.equal(readLesson({ getItem: () => 'x' }, today), null)
})

test('cost is measured on your move', () => {
  const report = { path: ['e4', 'c5'], moves: ['e4', 'c5', 'a3', 'd6', 'h3'] }
  assert.deepEqual(costly({ ...report, kind: 'you' }), { path: ['e4', 'c5'], san: 'a3' })
  assert.deepEqual(costly({ ...report, path: ['e4'], kind: 'gap' }), { path: ['e4', 'c5'], san: 'a3' })
  assert.equal(costly({ path: ['e4'], moves: ['e4', 'c5'], kind: 'gap' }), null)
})

test('suggestion is popular but sound, and filters read naturally', () => {
  assert.equal(suggest([{ san: 'a', cp: 40, share: 0.1 }, { san: 'b', cp: 20, share: 0.5 }, { san: 'c', cp: -60, share: 0.9 }]).san, 'b')
  assert.equal(suggest([]), undefined)
  assert.equal(filterText({ ratings: ['1600', '1800'], speeds: ['blitz', 'rapid'] }), 'Rejting 1600 do 1999, blitz i rapid')
  assert.equal(filterText({ ratings: ['2500'], speeds: ['rapid'] }), 'Rejting 2500 i više, rapid')
  assert.deepEqual(readFilter('{"ratings":[]}'), defaultFilter)
})
