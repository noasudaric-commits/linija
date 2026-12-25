import assert from 'node:assert/strict'
import test from 'node:test'
import { applyGames, downloadGames, habits, reviewGames } from '../src/games.ts'

const book = (variations, side) => [{ name: 'Glavni', side, repertoire: { history: [], variations } }]
const rep = { w: book({ e4: { e5: { Nf3: {} } } }, 'w'), b: book({ e4: { c5: {} } }, 'b') }
const game = (white, black, moves) => `[Event "x"]\n[White "${white}"]\n[Black "${black}"]\n\n${moves} *\n`

test('reports own deviation, opponent gap and end of preparation', () => {
  const pgn = [game('Ja', 'a', '1. e4 e5 2. Bc4'), game('b', 'ja', '1. d4 d5'), game('ja', 'c', '1. e4 e5 2. Nf3 Nc6')].join('\n')
  assert.deepEqual(reviewGames(pgn, 'ja', rep).map((r) => [r.kind, r.played]), [['you', 'Bc4'], ['gap', 'd4'], ['end', 'Nc6']])
})

test('downloads the last two Chess.com months and explains failures', async () => {
  const base = 'https://api.chess.com/pub/player/ja/games'
  const pages = {
    [`${base}/archives`]: JSON.stringify({ archives: ['10', '11', '12'].map((m) => `${base}/2026/${m}`) }),
    [`${base}/2026/11/pgn`]: game('ja', 'a', '1. e4 e5'),
    [`${base}/2026/12/pgn`]: game('b', 'ja', '1. d4 d5'),
  }
  const load = async (url) => new Response(pages[url] ?? '', { status: url in pages ? 200 : 404 })
  assert.deepEqual(reviewGames(await downloadGames('Chess.com', ' Ja ', load), 'ja', rep).map((r) => r.color), ['b', 'w'])
  await assert.rejects(downloadGames('Lichess', 'nitko', load), /no user with that name/)
  await assert.rejects(downloadGames('Lichess', 'ja', async () => { throw new TypeError('x') }), /is not reachable/)
})

test('picks the repertoire that follows the game longest and counts repeated deviations', () => {
  const books = { ...rep, w: [...rep.w, ...book({ d4: { d5: { c4: {} } } }, 'w')] }
  const reports = reviewGames([game('ja', 'a', '1. d4 d5 2. Nf3'), game('ja', 'b', '1. d4 d5 2. Nf3 Nf6'), game('ja', 'c', '1. e4 c5')].join('\n'), 'ja', books)
  assert.deepEqual(reports.map((r) => [r.book, r.kind]), [[1, 'you'], [1, 'you'], [0, 'gap']])
  assert.deepEqual(habits(reports, 'you').map((h) => [h.report.played, h.count]), [['Nf3', 2]])
})

test('hits from new games count as reviews once, and only when due', () => {
  const reports = reviewGames([game('ja', 'a', '1. e4 e5 2. Nf3 Nc6'), game('ja', 'b', '1. e4 e5 2. Bc4')].join('\n'), 'ja', rep)
  const first = applyGames({}, reports, rep, [], 1000)
  assert.equal(first.hits, 2)
  assert.deepEqual(Object.keys(first.cards), ['w  > e4', 'w e4 e5 > Nf3'])
  assert.equal(applyGames(first.cards, reports, rep, first.seen, 1e15).hits, 0)
  assert.equal(applyGames(first.cards, reports, rep, [], 1000).hits, 0)
})
