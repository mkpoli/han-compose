import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { pointsBox, svgPath } from '../src/geometry.js'
import { constants, character } from './fixtures/small-export.js'

const ji = '卽\u{E0102}'
const insect = character('虫', [[50, 20, 230, 710]])
function make(fontStyle, exclude = [], own = null) {
  const rec = key => key === '虫' ? insect : key === ji ? own : null
  return new Composer({ manifest: { constants, spelled: [] }, layout: null, rec, hosts: () => [], places: () => [] },
    { fontStyle, exclude })
}

const ALL_FACES = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']

for (const face of ALL_FACES) {
  test(face + ' has two bars attached to one continuous upright below 白 without foreign fallback', () => {
    const composer = make(face)
    const glyph = composer.glyph(ji)
    expect(glyph).toBeTruthy()
    const left = glyph.contours.filter(c => {
      const [x, y, right, top] = pointsBox(c.light)
      return x < 200 && right < 535 && y < 0 && top > 640
    })
    expect(left).toHaveLength(1)
    const ends = new Set()
    const points = left[0].light
    for (let i = 0; i < points.length; i += 2) {
      const y = points[i + 1]
      if (points[i] > 385 && y < 310) ends.add(y < 165 ? 'low' : 'high')
    }
    expect(ends.size).toBe(2)
    const group = composer.compose('⿰虫' + ji)
    expect(group).toHaveLength(2)
    expect(composer.ink(ji)).toBeGreaterThan(0)
    expect(svgPath(group)).not.toMatch(/NaN|Infinity/)
    expect(composer.cellLayout(composer.parse('⿰虫' + ji)).map(p => p.leaf)).toEqual([0, 1])
    const donors = face === 'fangsong' ? '皇即丨二' : ['sans', 'serif'].includes(face) ? '卽鄕丨' : '卽丨二'
    for (const donor of [ji, ...donors])
      expect(make(face, [donor]).glyph(ji)).toBeFalsy()
  })
}

test('a supplied native outline wins; bundled or foreign fallbacks never win; adjacent selectors stay untouched', () => {
  for (const face of ALL_FACES) {
    expect(make(face, [], insect).glyphRecord(ji)).toBe(insect.G)
    expect(make(face, [], { ...insect, f: [1, 0] }).glyphRecord(ji)).toBe(insect.G)
    for (const flag of [{ v: 0 }, { k: 1 }])
      expect(make(face, [], { G: { ...insect.G, ...flag } }).glyphRecord(ji)).toBe(make(face).glyphRecord(ji))
    expect(make(face, ['丨'], { G: { ...insect.G, k: 1 } }).glyphRecord(ji)).toBeFalsy()
    expect(make(face, ['丨'], { G: make(face).glyphRecord(ji) }).glyphRecord(ji)).toBeFalsy()
    const bundled = { G: { ...insect.G, bundled: true, v: 0 } }
    expect(make(face, [], bundled).glyphRecord(ji)).toBe(make(face).glyphRecord(ji))
    const foreignRec = { ...insect, f: 1 }
    expect(make(face, [], foreignRec).glyphRecord(ji)).toBe(make(face).glyphRecord(ji))
    const foreignGlyph = { G: { ...insect.G, f: 1, v: 0 } }
    expect(make(face, [], foreignGlyph).glyphRecord(ji)).toBe(make(face).glyphRecord(ji))
    // When a donor is excluded, never fall back to a foreign or bundled record (including via pieceOf).
    expect(make(face, ['丨'], foreignRec).glyphRecord(ji)).toBeFalsy()
    expect(make(face, ['丨'], foreignGlyph).glyphRecord(ji)).toBeFalsy()
    expect(make(face, ['丨'], bundled).glyphRecord(ji)).toBeFalsy()
    expect(make(face, ['丨'], foreignRec).pieceOf({ h: ji, k: [0], b: [50, 20, 230, 710] }).contours).toHaveLength(0)
    expect(make(face, ['丨'], bundled).pieceOf({ h: ji, k: [0], b: [50, 20, 230, 710] }).contours).toHaveLength(0)
  }
  // Unknown fontStyle also never falls back to a bundled or foreign outline.
  expect(make('unknown-style', [], { G: { ...insect.G, bundled: true, v: 0 } }).glyphRecord(ji)).toBeFalsy()
  expect(make('unknown-style', [], { ...insect, f: 1 }).glyphRecord(ji)).toBeFalsy()
  for (const key of ['卽', '卽\u{E0100}', '卽\u{E0101}']) expect(make('regular').glyph(key)).toBeFalsy()
})
