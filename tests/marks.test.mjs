import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { labels } from '../src/gamereview.ts'

const css = readFileSync(new URL('../src/App.css', import.meta.url), 'utf8')
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const light = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05) }

test('a black piece stays visible on every highlighted square', () => {
  const rule = (kind) => css.match(new RegExp(`\\.board \\.${kind}\\.last, [^{]*\\{ background-color: color-mix\\(in srgb, var\\(--mark, (#\\w{6})\\) (\\d+)%`))
  const boards = [...css.matchAll(/--l: (#\w{6}); --d: (#\w{6})/g)]
  assert.equal(boards.length, 4)
  for (const [kind, group] of [['light', 1], ['dark', 2]]) {
    // Bez pričuvne boje polje bi ostalo prozirno, pa bi se vidjela crna podloga stranice.
    const [, fallback, share] = rule(kind)
    for (const board of boards) for (const mark of [fallback, ...Object.values(labels).map(([, color]) => color)]) {
      const mixed = rgb(mark).map((v, i) => (v * share + rgb(board[group])[i] * (100 - share)) / 100)
      assert.ok(contrast(mixed, rgb('#17191f')) >= 3, `${kind} ${board[group]} ${mark}: ${contrast(mixed, rgb('#17191f')).toFixed(2)}`)
    }
  }
})
