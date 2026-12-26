import assert from 'node:assert/strict'
import test from 'node:test'
import { Chess } from 'chess.js'
import { starters } from '../src/starters.ts'
import { addLines, pickReply } from '../src/train.ts'

test('every starter line is legal', () => {
  for (const line of starters.flatMap((s) => s.lines)) {
    const game = new Chess()
    for (const san of line.split(' ')) assert.equal(game.move(san).san, san, line)
  }
})

test('lines merge without removing what was there', () => {
  assert.deepEqual(addLines({ d4: {} }, ['e4 e5', 'e4 c5']), { d4: {}, e4: { e5: {}, c5: {} } })
})

import { dueCount, review } from '../src/schedule.ts'

test('branches with more due positions are picked more often', () => {
  const node = { e5: {}, c5: {} }
  assert.equal(pickReply(node, () => 0, 0.6), 'c5')
  assert.equal(pickReply(node, (san) => (san === 'e5' ? 3 : 0), 0.6), 'e5')
  assert.equal(pickReply({}, () => 0), undefined)
})

test('correct answers postpone a position and mistakes bring it back', () => {
  const good = review(undefined, true, 0)
  assert.equal(good.due, 86_400_000)
  assert.equal(review(good, false, 5).due, 5)
  const tree = { e4: { e5: { Nf3: {} } } }
  assert.equal(dueCount(tree, [], 'w', {}, 0), 2)
  assert.equal(dueCount(tree, [], 'w', { 'w ': good }, 0), 1)
})

test('ready repertoires end on your move and never disagree with themselves', () => {
  for (const { side, name, lines } of starters) {
    const answers = new Map()
    for (const line of lines) {
      const moves = line.split(' ')
      assert.equal(moves.length % 2 === 1, side === 'w', `${name}: ${line}`)
      moves.forEach((san, i) => {
        if ((i % 2 === 0) !== (side === 'w')) return
        const before = moves.slice(0, i).join(' ')
        assert.equal(answers.get(before) ?? san, san, `${name}: ${before}`)
        answers.set(before, san)
      })
    }
  }
})

test('the next due position is on your turn, and nothing due gives null', async () => {
  const { nextDue } = await import('../src/train.ts')
  const { record } = await import('../src/schedule.ts')
  const tree = { e4: { c6: { d4: { d5: {} } } } }
  const now = Date.now()
  assert.deepEqual(nextDue(tree, 'b', {}, now), ['e4'])
  const one = record({}, 'b', ['e4'], ['c6'], 'c6', now)
  assert.deepEqual(nextDue(tree, 'b', one, now), ['e4', 'c6', 'd4'])
  const all = record(one, 'b', ['e4', 'c6', 'd4'], ['d5'], 'd5', now)
  assert.equal(nextDue(tree, 'b', all, now), null)
})
