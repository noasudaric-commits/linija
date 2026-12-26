import assert from 'node:assert/strict'
import test from 'node:test'
import { confirmed, hints, nextLevel, ownMove, passed, positions, reason, resultOf, spoken, threatOf, verdict } from '../src/coach.ts'
import { weakness } from '../src/opponent.ts'
import { Chess } from 'chess.js'

const at = (moves) => positions(moves.split(' ')).at(-1)
const look = (cp, ...pv) => ({ cp, best: pv[0] ?? '', pv })

test('a threat is what the opponent would do after a pass, and only when it matters', () => {
  const fen = at('e4 e5 Bc4 Nc6 Qh5 Nf6') // bijeli na potezu nakon Nf6, prijeti Nxh5
  assert.equal(passed(fen).split(' ')[1], 'b')
  assert.deepEqual(threatOf(fen, look(500, 'h5f7'), look(700, 'f6h5')), { from: 'f6', to: 'h5', text: 'I am threatening Nxh5, which wins your queen on h5.' })
  const mate = at('e4 e5 Qh5 Nc6 Bc4 a6').replace(' w ', ' b ')
  assert.match(threatOf(mate, look(-300, 'g7g6'), look(19999, 'h5f7')).text, /Qxf7, which is checkmate/)
  // Izmjena ne osvaja ništa, a sitna razlika u ocjeni nije prijetnja.
  assert.equal(threatOf(at('e4 e5 Nf3 Nc6'), look(30, 'f1b5'), look(20, 'g8f6')), null)
  assert.equal(passed(at('e4 e5 Qh5 Ke7 Qxe5+')), null)
  const threat = threatOf(fen, look(500, 'h5f7'), look(700, 'f6h5'))
  assert.equal(confirmed(fen, threat, look(-700, 'd2d3')), true)
  // Ako dama odmah uzme natrag jednako vrijedno, prijetnja se ne spominje.
  assert.equal(confirmed(fen, { ...threat, text: 'x wins your queen' }, look(0, 'c4f7', 'e8e7', 'f7h5')), false)
})

test('a bad move is explained by what really happens', () => {
  const before = at('e4 e5 Nf3 Nc6'), after = at('e4 e5 Nf3 Nc6 Nxe5')
  assert.equal(reason(before, after, look(30, 'f1b5'), look(250, 'c6e5')), 'I can take your knight on e5 with Nxe5, and that wins material.')
  const g4 = positions(['f3', 'e5', 'g4'])
  const row = { san: 'g4', label: 'blunder' }
  assert.equal(verdict(g4[2], g4[3], row, look(-50, 'e2e4'), look(19999, 'd8h4'), 2, false), 'g4 is a blunder. It lets me play Qh4, which is checkmate.')
  // Bolji potez kaže se tek kad se potez više ne vraća.
  assert.match(verdict(g4[2], g4[3], row, look(-50, 'e2e4'), look(19999, 'd8h4'), 2, true), /Better was e4 \(it takes the centre\)\.$/)
})

test('hints go from the goal to the piece to the move', () => {
  const found = hints(at('e4 e5 Nf3 Nc6 Bc4 Nf6'), look(20, 'e1g1'), null)
  assert.deepEqual(found.map((h) => h.text), ['Think about the safety of your king.', 'Look at your king on e1.', 'I suggest O-O. It castles the king to safety.'])
  assert.equal(found[1].from, found[1].to)
  assert.match(hints(at('e4 e5 Qh5 Nc6 Bc4 Nf6'), look(19999, 'h5f7'), null)[0].text, /forced checkmate in one move/)
})

test('a missed mate in a winning position is not called the best move', () => {
  const before = at('e4 e5 Qh5 Nc6 Bc4 Nf6'), after = at('e4 e5 Qh5 Nc6 Bc4 Nf6 Bxf7+')
  assert.equal(verdict(before, after, { san: 'Bxf7+', label: 'good' }, look(19999, 'h5f7'), look(-900, 'e8e7'), 6, true), 'Bxf7+ keeps you winning, but Qxf7# was checkmate at once.')
})

test('a knight that moves from the last rank in the endgame is not developed', () => {
  assert.equal(ownMove('4n1k1/8/8/8/8/8/5PPP/6K1 b - - 0 45', { san: 'Nf6', label: 'best' }), 'I played Nf6.')
  assert.match(ownMove(at('e4 e5'), { san: 'Nf3', label: 'best' }), /develops the knight/)
})

test('the coach admits its own mistake and speaks notation in words', () => {
  assert.match(ownMove(at('e4'), { san: 'f6', label: 'mistake' }), /That was a mistake\. Can you see how to use it\?$/)
  assert.equal(spoken('I am threatening Nxe5+, then O-O and exd8=Q#.'), 'I am threatening knight takes e5, check, then castling kingside and e takes d8, promoting to a queen, checkmate.')
  assert.equal(spoken('Look at your pawn on e4.'), 'Look at your pawn on e4.')
})

test('strength follows results, help and limits', () => {
  assert.equal(nextLevel(1200, 'win', 0), 1300)
  assert.equal(nextLevel(1200, 'win', 9), 1200)
  assert.equal(nextLevel(1200, 'loss', 0), 1100)
  assert.equal(nextLevel(600, 'loss', 0), 600)
  assert.deepEqual(weakness(800), { depth: 4, lines: 24, heat: 260, random: 0.18 })
  assert.equal(weakness(1200).depth, 5)
  assert.equal(weakness(1400), undefined)
  assert.ok(weakness(600).random > weakness(1000).random)
})

test('results are told from the player’s side', () => {
  const mated = new Chess(); for (const m of ['f3', 'e5', 'g4', 'Qh4#']) mated.move(m)
  assert.equal(resultOf(mated, 'w', false).result, 'loss')
  assert.equal(resultOf(mated, 'b', false).result, 'win')
  assert.equal(resultOf(new Chess(), 'w', false), null)
  assert.equal(resultOf(new Chess(), 'w', true).result, 'loss')
})
