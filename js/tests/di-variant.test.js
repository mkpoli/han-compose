import { expect, test } from 'bun:test'
import { pointsBox } from '../src/geometry.js'
import { Composer } from '../src/compose.js'
import { constants, character } from './fixtures/small-export.js'

const di = '啇\u{E0102}'
const stem = character('扌', [[80, 0, 200, 790]])
function make(fontStyle, exclude = [], own = null) {
  const rec = key => key === '扌' ? stem : key === di ? own : null
  return new Composer({ manifest: { constants, spelled: [] }, layout: null, rec, hosts: () => [], places: () => [] },
    { fontStyle, exclude })
}

for (const face of ['woodblock', 'fangsong', 'regular', 'pen-writing']) {
  test(face + ' separates the short bar above 啇 and places the selector as one part', () => {
    const composer = make(face)
    const glyph = composer.glyph(di)
    const top = glyph.contours.filter(c => pointsBox(c.light)[1] > glyph.box[3] - 120)
    expect(top).toHaveLength(1)
    const [left, bottom, right] = pointsBox(top[0].light)
    expect(right - left).toBeGreaterThan(350)
    expect(bottom).toBeGreaterThan(Math.max(...glyph.contours.filter(c => c !== top[0]).map(c => pointsBox(c.light)[3])))
    const tree = composer.parse('⿰扌' + di)
    expect(composer.cellLayout(tree).map(p => p.leaf)).toEqual([0, 1])
    const parts = composer.compose('⿰扌' + di)
    expect(parts).toHaveLength(2)
    expect(parts.every(p => [...p.target, ...p.weight].every(Number.isFinite))).toBe(true)
    for (const donor of [di, '示', face === 'fangsong' ? '摘' : '啇'])
      expect(make(face, [donor]).glyph(di)).toBeFalsy()
  })
}

test('other selectors and supplied outlines retain their original sources', () => {
  expect(make('regular', [], stem).glyphRecord(di)).toBe(stem.G)
  for (const key of ['啇', '啇\u{E0100}', '啇\u{E0101}']) expect(make('regular').glyph(key)).toBeFalsy()
  for (const face of ['sans', 'serif']) expect(make(face).glyph(di)).toBeFalsy()
})

test('the face cut supersedes the bundled Mincho outline but keeps its own metrics', () => {
  const fallback = { G: { ...stem.G, v: 0, bundled: true } }
  const record = make('regular', [], fallback).rec(di)
  expect(record.G).toBe(make('regular').glyphRecord(di))
  expect(record.o).toBe(record.G.p.length)
  expect(make('serif', [], fallback).glyphRecord(di)).toBe(fallback.G)
})
