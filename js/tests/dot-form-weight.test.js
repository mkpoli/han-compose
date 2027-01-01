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

for (const fontStyle of ['sans', 'serif']) {
  const face = masters[fontStyle]
  const make = (exclude = []) => new Composer({
    manifest: { constants: { ...constants, ...face.constants }, spelled: [] }, layout: null, hosts: () => [], places: () => [],
    rec: key => ['氵', '立', '金'].includes(key) ? { G: face.氵, ink: face.waterInk } : face[key]?.p ? { G: face[key] } : null,
  }, { fontStyle, exclude })
  for (const [left, right, hosts] of [['氵', '半', ['伴', '泮']], ['氵', '肖', ['消', '消\u{E0101}']],
    ['金', '肖', ['消', '銷']], ['立', '肖', ['䇌', '䇌']]]) {
    test(`${fontStyle} keeps the two sides of ${left}${right} editable at the native dot angle`, () => {
      const c = make()
      for (const i of [0, 1, 2, 3]) {
        const text = '⿰' + left + right + String.fromCodePoint(0xE0100 + i)
        for (const pair of [c.compose(text), c.cellLayout(c.parse(text))]) {
          expect(pair).toHaveLength(2)
          expect(pair[1].origin).toBe('host ' + hosts[i % 2])
          const [a, b] = pair.map(p => raster([p], 512))
          expect(a.some((v, i) => v && b[i])).toBe(false)
        }
      }
    })
  }

  test(`${fontStyle} both dot directions use the same narrow 䇌 stem and 月`, () => {
    const c = make()
    for (const cells of [false, true]) {
      const pairs = [0, 1, 2, 3].map(i => {
        const text = '⿰立肖' + String.fromCodePoint(0xE0100 + i)
        return cells ? c.cellLayout(c.parse(text)) : c.compose(text)
      })
      for (const i of [0, 1]) expect(svgPath(pairs[i])).toBe(svgPath(pairs[i + 2]))
      const [base, variant] = pairs.map(row => row[1])
      expect(variant.source).toEqual(base.source)
      const dots = []
      base.part.contours.forEach((c, i) => {
        const alt = variant.part.contours[i]
        if (c === alt) return
        dots.push(i)
        expect(pointsBox(c.light)[1]).toBeGreaterThan(500)
        expect(pointsBox(alt.light)[1]).toBeGreaterThan(500)
      })
      expect(dots).toHaveLength(2)
      const mask = subset => raster([{ ...variant, part: { ...variant.part, contours:
        variant.part.contours.filter((_, i) => dots.includes(i) === subset) } }], 1024)
      const body = mask(false)
      expect(mask(true).some((v, i) => v && body[i])).toBe(false)
    }
    expect(make(['消']).compose('⿰立肖\u{E0101}')[1].origin).not.toBe('host 䇌')
  })

  test(`${fontStyle} fits nested rows and leaves a reflected operand in its own frame`, () => {
    const c = make()
    const nested = c.compose('⿱⿰氵肖\u{E0101}肖\u{E0101}')
    expect(nested.slice(0, 2).map(p => p.origin)).toEqual(['host 消\u{E0101}', 'host 消\u{E0101}'])
    const reflected = '⿰氵⿾肖\u{E0101}'
    expect(svgPath(c.compose(reflected))).toBe(svgPath(make(['消']).compose(reflected)))
  })

  test(`${fontStyle} skips host fitting for a wrong-angle variant or disabled hosts`, () => {
    const c = make(), rec = c.data.rec
    c.data.rec = key => rec(key === '消\u{E0101}' ? '消' : key)
    for (const left of ['氵', '立']) {
      const text = '⿰' + left + '肖\u{E0103}'
      expect(svgPath(c.compose(text))).toBe(svgPath(make(['消']).compose(text)))
    }
    c.hosted = false
    expect(c.compose('⿰立肖\u{E0100}')[1].origin).not.toBe('host 䇌')
  })

  test(`${fontStyle} respects an excluded native pair`, () => {
    expect(make(['泮']).compose('⿰氵半\u{E0101}')[1].origin).not.toBe('host 泮')
  })
}
