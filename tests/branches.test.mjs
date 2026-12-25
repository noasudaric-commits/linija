import assert from 'node:assert/strict'
import test from 'node:test'
import { branchesOf, nextIn, removeBranch, renameBranch } from '../src/branches.ts'
import { exportPgn, importPgn } from '../src/pgn.ts'
import { parseWorkspace, serializeWorkspace, emptyWorkspace } from '../src/repertoireStorage.ts'
import { addLines } from '../src/train.ts'
import { addMove, countMoves } from '../src/variations.ts'

const schmidt = 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6', classical = 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Bc5'
const scotch = () => ({ history: schmidt.split(' '), variations: addLines({}, [schmidt, classical]) })

test('one repertoire holds many lines, named after their openings', () => {
  const list = branchesOf({ ...scotch(), variations: addLines({}, [schmidt, classical, 'd4 d5 c4']) })
  assert.deepEqual(list.map((b) => b.name), ['Scotch Game: Schmidt Variation', 'Scotch Game: Classical Variation', "Queen's Gambit"])
  assert.deepEqual(list.map((b) => b.split), [7, 7, 0])
})

test('a second own move in the same position makes a new line and keeps the first', () => {
  const rep = scotch()
  const variations = addMove(rep.variations, ['e4', 'e5'], 'Nc3')
  assert.equal(branchesOf({ ...rep, variations }).length, 3)
  assert.equal(countMoves(variations), countMoves(rep.variations) + 1)
})

test('a line keeps its name when it grows, and an empty name restores the opening', () => {
  let rep = scotch()
  rep = renameBranch(rep, branchesOf(rep)[0], 'My weapon')
  rep = { ...rep, variations: addMove(rep.variations, schmidt.split(' '), 'Nxc6') }
  assert.deepEqual(branchesOf(rep).map((b) => b.name), ['My weapon', 'Scotch Game: Classical Variation'])
  rep = renameBranch(rep, branchesOf(rep)[0], ' ')
  assert.match(branchesOf(rep)[0].name, /^Scotch Game/)
  // Naziv koji pokriva više linija ne mijenja se svima.
  const wide = { ...scotch(), chapters: [{ name: 'Scotch', path: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'] }] }
  assert.deepEqual(branchesOf(renameBranch(wide, branchesOf(wide)[1], 'Bc5')).map((b) => b.name), ['Scotch', 'Bc5'])
})

test('deleting a line removes only its own moves', () => {
  const rep = scotch()
  const next = removeBranch(rep, branchesOf(rep)[0])
  assert.deepEqual(branchesOf(next).map((b) => b.path.at(-1)), ['Bc5'])
  assert.equal(countMoves(next.variations), 8)
  assert.deepEqual(next.history, schmidt.split(' ').slice(0, -1))
})

test('training one line follows it, but lets you leave it', () => {
  const { variations } = scotch()
  const only = classical.split(' ')
  assert.equal(nextIn(only, only.slice(0, 7), variations), 'Bc5')
  assert.equal(nextIn(only, ['e4', 'e5', 'Nc3'], variations), undefined)
})

test('marks and comments survive PGN and backup, and old data stays as it was', () => {
  const key = 'e4 e5 Nf3'
  const rep = { ...scotch(), history: [], notes: { [key]: 'main move' }, marks: { [key]: '!', e4: '!!', 'e4 e5': '?!' } }
  const pgn = exportPgn(rep)
  assert.match(pgn, /Nf3 \$1 \{main move\}/)
  assert.deepEqual(importPgn({ history: [], variations: {} }, pgn).repertoire, rep)
  assert.deepEqual(importPgn({ history: [], variations: {} }, '1. e4!? e5?? 2. Nf3 !').repertoire.marks, { e4: '!?', 'e4 e5': '??', [key]: '!' })
  // Postojeća oznaka ima prednost pred uvezenom.
  assert.equal(importPgn(rep, '1. e4?').repertoire.marks.e4, '!!')
  const workspace = { ...emptyWorkspace(), others: [{ name: 'Old', side: 'b', repertoire: rep }] }
  workspace.repertoires.w = rep
  assert.deepEqual(parseWorkspace(serializeWorkspace(workspace)), workspace)
  const old = { ...emptyWorkspace(), repertoires: { w: scotch(), b: { history: [], variations: {} } } }
  assert.deepEqual(parseWorkspace(serializeWorkspace(old)), old)
  const broken = JSON.parse(serializeWorkspace(workspace))
  broken.repertoires.w.marks.e4 = 'x'
  assert.equal(parseWorkspace(JSON.stringify(broken)).repertoires.w.marks.e4, undefined)
})
