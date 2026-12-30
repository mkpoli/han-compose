import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { groupRings, pointsBox, raster, svgPath, union } from '../src/geometry.js'
import { constants, records } from './fixtures/small-export.js'
// Noto Serif CJK JP 2.003 肖 VS18 and Noto Sans CJK JP 2.004 半, SIL OFL 1.1.
// Format 7 exports bdfd736a5724 and c66fb03ecbf9 respectively.
import masters from './fixtures/noto-dot-masters.json'

for (const [fontStyle, char, donor, index] of [['serif', '肖', '肖\u{E0101}', 1], ['sans', '半', '半', 0]]) {
  const form = i => char + String.fromCodePoint(0xE0100 + i)
  const composer = G => new Composer({
    manifest: { constants, spelled: [] }, layout: null, hosts: () => [], places: () => [],
    rec: key => key === donor && G ? { G } : records[key] ?? null,
  }, { fontStyle })
  const before = composer(null), after = composer(masters[fontStyle])
  const bounds = p => union(groupRings([p], 48).map(pointsBox))
  const ink = p => raster([p], 500).reduce((sum, v) => sum + v, 0)
  test(`${fontStyle} weights both selectors for the same ${char} dots in their own box`, () => {
    for (const i of [index, index + 2]) {
      const text = '⿰木' + form(i)
      const a = before.compose(text), b = after.compose(text)
      expect(svgPath([b[0]])).toBe(svgPath([a[0]]))
      expect(ink(b[1])).toBeGreaterThan(ink(a[1]) * 1.1)
      bounds(b[1]).forEach((edge, k) => expect(Math.abs(edge - bounds(a[1])[k])).toBeLessThan(0.1))
      expect(svgPath(after.compose(form(i)))).toBe(svgPath(before.compose(form(i))))
    }
  })
  test(`${fontStyle} leaves a different outline and the opposite dots alone`, () => {
    const other = '⿰木' + form(1 - index)
    const text = '⿰木' + form(index)
    expect(svgPath(after.compose(other))).toBe(svgPath(before.compose(other)))
    expect(svgPath(composer(records.木.G).compose(text))).toBe(svgPath(before.compose(text)))
  })
}
