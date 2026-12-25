import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import { candidates, expected, explain } from '../src/candidates.ts'
import { challenge } from '../src/account.ts'

const fen = new Chess().fen()
const stats = { white: 500, draws: 300, black: 200, moves: [
  { san: 'e4', white: 300, draws: 200, black: 100 }, { san: 'd4', white: 195, draws: 100, black: 100 }, { san: 'a3', white: 5, draws: 0, black: 0 }] }

test('merges statistics, engine and own moves, and sorts them', () => {
  const evals = { d4: 40, e4: 30, Nf3: 35 }
  const list = (sort, side = 'w') => candidates(fen, side, ['c4'], stats, evals, sort).map((r) => r.san)
  assert.deepEqual(list('popular'), ['e4', 'd4', 'a3', 'Nf3', 'c4'])
  assert.deepEqual(list('eval').slice(0, 3), ['d4', 'Nf3', 'e4'])
  // Potez s pet partija ima 100% uspjeha, ali ne smije biti prvi.
  assert.deepEqual(list('score').slice(0, 2), ['e4', 'd4'])
  assert.deepEqual(list('score', 'b').slice(0, 2), ['d4', 'e4'])
  // Dok statistika po rejtingu ne stigne, poredak određuju majstori.
  assert.equal(candidates(fen, 'w', [], undefined, {}, 'popular', stats)[0].san, 'e4')
  const [e4] = candidates(fen, 'w', ['e4'], stats, evals, 'popular')
  assert.equal(e4.mine, true)
  assert.equal(e4.name, "King's Pawn Game")
  assert.ok(Math.abs(e4.score - 400 / 600) < 1e-9)
})

test('login challenge matches the PKCE standard example', async () => {
  assert.equal(await challenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
})

test('explains opponent moves only with what is on the board', () => {
  const after = (...moves) => { const g = new Chess(); moves.forEach((m) => g.move(m)); return g.fen() }
  assert.equal(explain(after('e4'), 'c5'), 'Controls d4.')
  assert.equal(explain(after('e4', 'd5', 'exd5'), 'Qxd5'), 'Captures a pawn.')
  assert.equal(explain(after('e4', 'd5', 'exd5'), 'Nf6'), 'Develops the knight and attacks the pawn on d5.')
  assert.equal(explain(after('d4', 'd5', 'c4'), 'e6'), 'Supports the pawn on d5.')
  assert.equal(explain(after('e4'), 'g6'), 'Makes room for the bishop on g7.')
  assert.equal(explain(after('e4', 'e5', 'Nf3', 'Nc6', 'Bc4'), 'h6'), 'Takes g5 away from your pieces.')
})

test('says how often a move is met', () => {
  assert.deepEqual([0.9, 0.46, 1 / 15, 0.0001, 0, NaN].map(expected), ['most games', '1 in 2 games', '1 in 15 games', 'very rare', '', ''])
})
