import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { pointsBox, raster } from '../src/geometry.js'
import { constants } from './fixtures/small-export.js'
import regularPig from './fixtures/regular-pig.json' with { type: 'json' }
// Nôm Na Tống, Zhuque FangSong, Kureedo, the Serif and Regular fallback outlines (exports bb67056 and bdfd736).
import branches from './fixtures/pig-branches.json' with { type: 'json' }

test('regular (TW-Kai) cuts the middle left-falling stroke out of ㇯豕㇒', () => {
  const data = { manifest: { constants, spelled: [] }, layout: null,
    rec: key => key === '豕' ? { G: regularPig } : null, hosts: () => [], places: () => [] }
  const drawn = new Composer(data, { fontStyle: 'regular' }).compose('㇯豕㇒')
  expect(drawn.map(part => part.origin)).toEqual(['glyph 豕 minus ㇒'])
  expect(drawn[0].part.contours).toHaveLength(1)
  const separated = new Composer(data, { fontStyle: 'regular', separate: true }).compose('㇯豕㇒')
  expect(separated.map(part => [part.origin, Boolean(part.cut)])).toEqual([
    ['glyph 豕 minus ㇒', false],
    ['stroke of 豕', true],
  ])
  // The excised ㇒ is the middle-left stroke (matching U+27C27 𧰧), not the upper-right ㇒.
  const bodyBox = pointsBox(separated[0].part.contours[0].light)
  const strokeBox = pointsBox(separated[1].part.contours[0].light)
  const midX = (bodyBox[0] + bodyBox[2]) / 2
  expect(strokeBox[2]).toBeLessThan(midX)
  expect(strokeBox[0]).toBeLessThan(bodyBox[0] + (bodyBox[2] - bodyBox[0]) * 0.25)
})

for (const [fontStyle, records] of Object.entries(branches)) {
  test(`㇯𧰧㇒ takes the lower branch from stem to tip in ${fontStyle} (#1027)`, () => {
    const data = { manifest: { constants, spelled: [] }, layout: null,
      rec: key => records[key], hosts: () => [], places: () => [] }
    const draw = (separate, sequence) => new Composer(data, { fontStyle, separate }).compose(sequence)
    const [body, stroke] = draw(true, '㇯𧰧㇒')
    expect(stroke?.cut).toBe(true)
    const [left, bottom, right, top] = pointsBox(stroke.part.contours[0].light)
    const [l, b, r, t] = body.source
    expect(left).toBeLessThan(l + (r - l) * 0.17)
    expect(right).toBeGreaterThan(l + (r - l) * 0.42)
    expect(top).toBeLessThan(b + (t - b) * 0.7)
    expect(bottom).toBeLessThan(b + (t - b) * 0.3)
    for (const w of [0, 0.5, 1]) {
      const weight = [w, w]
      const kept = raster([{ ...body, weight }], 512)
      const branch = raster([{ ...stroke, weight, cut: false }], 512)
      expect(branch.some(Boolean)).toBe(true)
      expect(branch.some((v, i) => v && kept[i])).toBe(false)
    }
    expect(draw(false, '㇯𧰧㇒')[0].part.contours).toEqual(body.part.contours)
  })
}

test('Regular can cut both branches directly when 𧰧 has no fallback', () => {
  const data = { manifest: { constants, spelled: [] }, layout: null, hosts: () => [], places: () => [],
    rec: key => key === '豕' ? { G: regularPig } : key === '𧰧' ? { s: '㇯豕㇒' } : null }
  const c = new Composer(data, { fontStyle: 'regular', separate: true })
  const [body, branch] = c.compose('㇯𧰧㇒')
  expect(branch.cut).toBe(true)
  expect(pointsBox(branch.part.contours[0].light)[1]).toBeLessThan(100)
  const mask = raster([body], 400)
  expect(raster([{ ...branch, cut: false }], 400).some((v, i) => v && mask[i])).toBe(false)
})

test('numbered ㇒ follows the requested occurrence', () => {
  const data = { manifest: { constants, spelled: [] }, layout: null, hosts: () => [], places: () => [],
    rec: key => branches.sans[key] }
  const c = new Composer(data)
  let automatic = false
  c.pigStroke = () => { automatic = true; return null }
  c.less = (_, __, index) => index === 1 ? [] : null
  c.subtracted(c.parse('㇯[1]𧰧㇒'), c.face, true)
  expect(automatic).toBe(false)
})
