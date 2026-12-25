import assert from 'node:assert/strict'
import test from 'node:test'
import { levels, nextLesson, readLevel, starterOf } from '../src/guide.ts'
import { gameLines } from '../src/mygames.ts'
import { fetchStats, needsSignIn } from '../src/explorer.ts'
import { starters } from '../src/starters.ts'
import { addLines } from '../src/train.ts'
import { countMoves } from '../src/variations.ts'

test('the first lesson is small and starts with the chosen opening', () => {
  for (const starter of starters) {
    const { variations, moves } = nextLesson({}, starter, 'new')
    assert.ok(moves >= 4 && moves <= 8, `${starter.name}: ${moves}`)
    assert.ok(countMoves(variations) <= 14, starter.name)
  }
  const italian = nextLesson({}, starterOf('w', 'Italian Game (2)'), 'new').variations
  assert.ok(italian.e4.e5.Nf3.Nc6.Bc4)
})

test('further lessons end with the whole repertoire and add something every time', () => {
  for (const starter of starters) for (const level of Object.keys(levels)) {
    let tree = {}
    for (let i = 0; i < 100; i++) {
      const next = nextLesson(tree, starter, level)
      if (!next.moves) break
      tree = next.variations
    }
    assert.equal(countMoves(tree), countMoves(addLines({}, starter.lines)), starter.name)
  }
})

test('unknown names and levels are handled', () => {
  assert.equal(starterOf('b', 'Italian Game'), undefined)
  assert.equal(starterOf('w', 'My lines'), undefined)
  assert.equal(readLevel({ getItem: () => 'toString' }), 'new')
})

const g = (moves, score = 1) => ({ moves: moves.split(' '), score })

test('lines from games take the usual move and repeated replies, and end on your move', () => {
  const games = [g('e4 e5 Nf3 Nc6'), g('e4 e5 Nf3 d6', 0), g('e4 e5 Bc4'), g('e4 c5 Nf3'), g('e4 c5 Nf3 d6'), g('d4 d5'), g('e4 a6 d4')]
  assert.deepEqual(gameLines(games, 'w').map((l) => [l.path.join(' '), l.n, l.score]), [['e4 e5 Nf3', 2, 0.5], ['e4 c5 Nf3', 2, 1]])
  assert.deepEqual(gameLines(games, 'b').map((l) => l.path.join(' ')), ['e4 e5'])
  assert.deepEqual(gameLines([g('e4 e5')], 'w'), [])
  assert.equal(gameLines([g('e4 e5 Nf3 Nc6 Bb5'), g('e4 e5 Nf3 Nc6 Bb5')], 'w', 2)[0].path.length, 3)
})

test('a refused masters request asks for a sign-in', async () => {
  const real = globalThis.fetch
  globalThis.fetch = async () => new Response('', { status: 401 })
  try {
    await assert.rejects(fetchStats('x', null, ''), (e) => /master games/.test(e.message) && needsSignIn(e.message))
  } finally { globalThis.fetch = real }
  assert.equal(needsSignIn('Too many requests. Wait a minute.'), false)
})
