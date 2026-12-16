import { expect, test } from 'bun:test'
import { componentParts, tianPair } from '../src/component-forms.js'
import { raster } from '../src/geometry.js'
import { compose, sketch } from '../src/loader.js'
import { onlyBundled } from '../src/local.js'
import { sourceFor } from '../src/source.js'
import { createVariationRegistry } from '../src/variation-registry.js'
import { tianFamily } from '../src/variants.js'

const longer = '天\u{E0100}', shorter = '天'
const pairs = [
  ['⿰', longer, shorter], ['⿰', shorter, longer],
  ['⿱', longer, shorter], ['⿱', shorter, longer],
]

test('selects each 天 independently and reopens its exact spelling', () => {
  const registry = createVariationRegistry([tianFamily])
  for (const [op, first, second] of pairs) {
    const choose = text => text === longer ? 'longer' : 'shorter'
    const start = registry.select(op + '天天', [0], tianFamily.id, choose(first))
    const pair = registry.select(start, [1], tianFamily.id, choose(second))
    expect(pair).toBe(op + first + second)
    expect(registry.at(pair, [0])[0].forms[0].text).toBe(first)
    expect(registry.at(pair, [1])[0].forms[0].text).toBe(second)
    expect(registry.select(pair, [1], tianFamily.id, choose(first))).toBe(op + first + first)
  }
  expect(registry.at('&GW-u5929-g;', [])[0].forms[0].id).toBe('shorter')
  expect(registry.familiesFor('天\u{E0101}')).toEqual([])
})

test('only the longer TW-Kai form borrows its first stroke from 不', () => {
  const withoutBu = text => componentParts(text, undefined, 'regular', true, new Set(['不']))
  expect(withoutBu(longer)).toBeNull()
  expect(withoutBu(shorter)).toHaveLength(1)
})

// In all six faces the first stroke ends above row 180 and the second below it.
function span(mask, start, end) {
  let left = 500, right = 0
  for (let i = start * 500; i < end * 500; i++) {
    if (!mask[i]) continue
    left = Math.min(left, i % 500)
    right = Math.max(right, i % 500)
  }
  return right - left
}

for (const fontStyle of ['sans', 'serif', 'woodblock', 'regular', 'fangsong', 'pen-writing']) {
  test(`only the first horizontal changes length in ${fontStyle}`, () => {
    const [long, short] = [longer, shorter].map(text => componentParts(text, undefined, fontStyle))
    expect(long[0].target).toEqual(short[0].target)
    const a = raster(long, 500), b = raster(short, 500)
    const second = span(a, 190, 320)
    expect(span(a, 0, 180)).toBeGreaterThan(second)
    expect(span(b, 0, 180)).toBeLessThan(second)
    expect(a.subarray(180 * 500)).toEqual(b.subarray(180 * 500))
    expect(componentParts('&GW-u5929-g;', undefined, fontStyle)[0].part).toBe(short[0].part)
    expect(componentParts('天\u{E0101}', undefined, fontStyle)).toBeNull()
  })

  test(`the inner sweep yields independently of stroke length in ${fontStyle}`, async () => {
    const opts = { fontStyle, separate: true }
    const draw = text => compose(sourceFor(text, opts), text, opts)
    const [left, right] = tianPair('⿰', ['天', '天'], [0, -120, 1000, 880], fontStyle)
    const mask = raster([...left, ...right], 500)
    const ink = (lo, hi) => mask.some((pixel, i) => pixel && i >= 450 * 500 && i % 500 >= lo && i % 500 < hi)
    expect(ink(0, 120)).toBe(true)
    expect(ink(130, 240)).toBe(false)
    expect(ink(390, 500)).toBe(true)
    const base = await draw('⿰天天')
    const stacked = await draw('⿱天天')
    for (const a of [shorter, longer, '&GW-u5929-g;']) {
      for (const b of [shorter, longer]) {
        const side = await draw('⿰' + a + b)
        const vertical = await draw('⿱' + a + b)
        expect(side.parts.map(p => p.box)).toEqual(base.parts.map(p => p.box))
        expect(vertical.parts.map(p => p.box)).toEqual(stacked.parts.map(p => p.box))
        if (a === '&GW-u5929-g;') expect(side.d).toBe((await draw('⿰天' + b)).d)
      }
    }
  })

  test(`both 天 spellings draw as single leaves offline in ${fontStyle}`, async () => {
    for (const [op, first, second] of pairs) for (const separate of [false, true]) {
      const pair = op + first + second
      const options = { fontStyle, separate }
      expect(onlyBundled(pair, separate, false, fontStyle)).toBe(true)
      const source = sourceFor(pair, options)
      const drawing = await compose(source, pair, options)
      expect(drawing.parts).toHaveLength(2)
      expect(drawing.origins[0]).toEndWith(first)
      expect(drawing.origins[1]).toEndWith(second)
      const axis = op === '⿰' ? 0 : 1
      const [a, b] = drawing.parts.map(part => part.box)
      expect(a[axis] + a[axis + 2]).toBeLessThanOrEqual(b[axis])
      expect(await sketch(source, pair, options)).toHaveLength(2)
    }
  })
}
