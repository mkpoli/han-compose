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

test('the face cut supersedes bundled and foreign fallbacks, keeps its own metrics, and honors donor exclusions', () => {
  const bundled = { G: { ...stem.G, v: 0, bundled: true } }
  const record = make('regular', [], bundled).rec(di)
  expect(record.G).toBe(make('regular').glyphRecord(di))
  expect(record.o).toBe(record.G.p.length)
  expect(make('serif', [], bundled).glyphRecord(di)).toBe(bundled.G)

  const foreign = { G: { ...stem.G, v: 0, f: 1 } }
  const replaced = make('regular', [], foreign).rec(di)
  expect(replaced.G).toBe(make('regular').glyphRecord(di))
  expect(Number.isFinite(replaced.ink)).toBe(true)

  // Excluding a donor must not retain a bundled or foreign fallback.
  expect(make('regular', ['示'], bundled).glyphRecord(di)).toBeFalsy()
  expect(make('regular', ['啇'], foreign).glyphRecord(di)).toBeFalsy()
})

test('regular and pen-writing cut seams have smooth heavy-master offsets without hooks or notches', () => {
  for (const [face, xMin, xMax, yMin, yMax] of [
    ['regular', 450, 580, 700, 730],
    ['pen-writing', 460, 540, 685, 705],
  ]) {
    const glyph = make(face).glyph(di)
    const seamDeltas = []
    for (const c of glyph.contours) {
      for (let i = 0; i < c.light.length; i += 2) {
        const lx = c.light[i], ly = c.light[i + 1]
        if (lx >= xMin && lx <= xMax && ly >= yMin && ly <= yMax) {
          seamDeltas.push([c.heavy[i] - lx, c.heavy[i + 1] - ly])
        }
      }
    }
    expect(seamDeltas.length).toBeGreaterThan(0)
    for (const [dx, dy] of seamDeltas) {
      expect(Math.abs(dx)).toBeLessThan(5)
      expect(dy).toBeGreaterThan(9)
    }
  }
})
