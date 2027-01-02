import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { pointsBox, raster } from '../src/geometry.js'
import { constants } from './fixtures/small-export.js'
import regularPig from './fixtures/regular-pig.json' with { type: 'json' }
import woodblockPig from './fixtures/woodblock-pig.json' with { type: 'json' }
// Native 豕 records from exports c66fb03, bdfd736 and bb67056.
import branches from './fixtures/pig-branches.json' with { type: 'json' }

test('regular (TW-Kai) cuts the middle left-falling stroke out of ㇯[1]豕㇒', () => {
  const data = { manifest: { constants, spelled: [] }, layout: null,
    rec: key => key === '豕' ? { G: regularPig } : null, hosts: () => [], places: () => [] }
  const drawn = new Composer(data, { fontStyle: 'regular' }).compose('㇯[1]豕㇒')
  expect(drawn.map(part => part.origin)).toEqual(['glyph 豕 minus ㇒'])
  expect(drawn[0].part.contours).toHaveLength(1)
  const separated = new Composer(data, { fontStyle: 'regular', separate: true }).compose('㇯[1]豕㇒')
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

const faces = { ...branches, regular: regularPig, woodblock: woodblockPig }
for (const [fontStyle, G] of Object.entries(faces)) {
  test(`㇯𧰧㇒ takes the lower branch from stem to tip in ${fontStyle} (#1027)`, () => {
    const records = { 豕: { G }, 𧰧: { s: '㇯豕㇒' } }
    const data = { manifest: { constants, spelled: [] }, layout: null,
      rec: key => records[key], hosts: () => [], places: () => [] }
    const draw = (separate, sequence) => new Composer(data, { fontStyle, separate }).compose(sequence)
    const [body, stroke] = draw(true, '㇯𧰧㇒')
    expect(stroke?.cut).toBe(true)
    expect(body.source).toEqual(G.b)
    const [source] = draw(false, '𧰧')
    expect(source.source).toEqual(G.b)
    expect(source.part.contours).toEqual(draw(false, '㇯[1]豕㇒')[0].part.contours)
    const whole = draw(false, '豕')[0]
    const apart = ['sans', 'serif'].includes(fontStyle)
    expect(Boolean(stroke.operandOnly)).toBe(apart)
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
      if (!apart) expect(branch.some((v, i) => v && kept[i])).toBe(false)
      const before = raster([{ ...source, weight }], 512)
      const native = raster([{ ...whole, weight }], 512)
      expect(before.some((v, i) => v && !kept[i])).toBe(true)
      expect(before.some((v, i) => v !== (kept[i] || branch[i]))).toBe(false)
      // Only the reversed joints of the older synthetic masters move outside 豕.
      const repaired = w && ['regular', 'woodblock'].includes(fontStyle)
      expect(kept.filter((v, i) => v && !native[i]).length).toBeLessThanOrEqual(repaired ? 6 : 0)
    }
    // A stale 𧰧 from another font must never displace the native construction.
    records['𧰧'] = { s: '⿸丆⿲丿㇁⿺乀丿', G: { ...(fontStyle === 'sans' ? branches.serif : branches.sans), v: 0 } }
    expect(draw(false, '㇯𧰧㇒')[0].part.contours).toEqual(body.part.contours)
    expect(draw(false, '𧰧')[0].part.contours).toEqual(source.part.contours)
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
    rec: key => key === '豕' ? { G: branches.sans } : null }
  const c = new Composer(data)
  let automatic = false
  const original = c.pigStroke.bind(c)
  c.pigStroke = (region, which) => {
    if (which === 'lower') automatic = true
    return original(region, which)
  }
  c.less = (_, __, index) => index === 1 ? [] : null
  c.subtracted(c.parse('㇯[1]𧰧㇒'), c.face, true)
  expect(automatic).toBe(false)
})
