import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { groupRings, pointsBox, raster, svgPath, union } from '../src/geometry.js'
import { constants, records } from './fixtures/small-export.js'
// Noto Serif CJK JP 2.003 and Noto Sans CJK JP 2.004, SIL OFL 1.1.
// Format 7 exports bdfd736a5724 and c66fb03ecbf9 respectively.
import masters from './fixtures/noto-dot-masters.json'

for (const fontStyle of ['serif', 'sans']) for (const char of ['半', '肖']) for (const index of [0, 1]) {
  const face = masters[fontStyle]
  const donor = index ? char + '\u{E0101}' : char
  const form = i => char + String.fromCodePoint(0xE0100 + i)
  const composer = (G, exclude = []) => new Composer({
    manifest: { constants: { ...constants, ...face.constants }, spelled: [] }, layout: null, hosts: () => [], places: () => [],
    rec: key => key === '氵' ? { G: face.氵, ink: face.waterInk } : key === donor && G ? { G } : records[key] ?? null,
  }, { fontStyle, exclude })
  const before = composer(null), after = composer(face[donor])
  const bounds = p => union(groupRings([p], 48).map(pointsBox))
  const ink = p => raster([p], 500).reduce((sum, v) => sum + v, 0)
  test(`${fontStyle} ${char} pair ${index} weights both selectors for the same dots in their own box`, () => {
    for (const i of [index, index + 2]) {
      const text = '⿰氵' + form(i)
      const a = before.compose(text), b = after.compose(text)
      expect(svgPath([b[0]])).toBe(svgPath([a[0]]))
      expect(ink(b[1])).toBeGreaterThan(ink(a[1]))
      bounds(b[1]).forEach((edge, k) => expect(Math.abs(edge - bounds(a[1])[k])).toBeLessThan(0.1))
      expect(svgPath(after.compose(form(i)))).toBe(svgPath(before.compose(form(i))))
    }
  })
  test(`${fontStyle} ${char} pair ${index} keeps the dots weighted in equal cells`, () => {
    const tree = after.parse('⿰氵' + form(index))
    const a = before.cellLayout(tree)[1], b = after.cellLayout(tree)[1]
    expect(ink(b)).toBeGreaterThan(ink(a))
    bounds(b).forEach((edge, k) => expect(Math.abs(edge - bounds(a)[k])).toBeLessThan(0.1))
  })
  test(`${fontStyle} ${char} pair ${index} leaves a different outline and the opposite dots alone`, () => {
    const other = '⿰氵' + form(1 - index)
    const text = '⿰氵' + form(index)
    expect(svgPath(after.compose(other))).toBe(svgPath(before.compose(other)))
    for (const key of [donor, char, form(index + 2)]) {
      const alias = '⿰氵' + form(index + 2)
      expect(svgPath(composer(face[donor], [key]).compose(alias))).toBe(svgPath(before.compose(alias)))
    }
    expect(svgPath(composer(records.木.G).compose(text))).toBe(svgPath(before.compose(text)))
  })
}
