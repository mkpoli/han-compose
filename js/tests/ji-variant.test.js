import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { pointsBox } from '../src/geometry.js'
import { constants, character } from './fixtures/small-export.js'

const ji = '卽\u{E0102}'
const fish = character('魚', [[50, 20, 230, 710]])
function make(fontStyle, exclude = [], own = null) {
  const rec = key => key === '魚' ? fish : key === ji ? own : null
  return new Composer({ manifest: { constants, spelled: [] }, layout: null, rec, hosts: () => [], places: () => [] },
    { fontStyle, exclude })
}

for (const face of ['woodblock', 'fangsong', 'regular', 'pen-writing']) {
  test(face + ' has two bars attached to one continuous upright below 白', () => {
    const composer = make(face)
    const glyph = composer.glyph(ji)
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
    expect(composer.compose('⿰魚' + ji)).toHaveLength(2)
    expect(composer.cellLayout(composer.parse('⿰魚' + ji)).map(p => p.leaf)).toEqual([0, 1])
    for (const donor of [ji, ...face === 'fangsong' ? '即白丨二' : '卽丨二'])
      expect(make(face, [donor]).glyph(ji)).toBeFalsy()
  })
}

test('a supplied native outline wins, a bundled one yields and adjacent selectors stay untouched', () => {
  expect(make('regular', [], fish).glyphRecord(ji)).toBe(fish.G)
  const bundled = { G: { ...fish.G, bundled: true, v: 0 } }
  expect(make('regular', [], bundled).glyphRecord(ji)).toBe(make('regular').glyphRecord(ji))
  for (const key of ['卽', '卽\u{E0100}', '卽\u{E0101}']) expect(make('regular').glyph(key)).toBeFalsy()
  for (const face of ['sans', 'serif']) expect(make(face).glyphRecord(ji)).toBeFalsy()
})
