import { expect, test } from 'bun:test'
import { componentParts, tianPair } from '../src/component-forms.js'
import { raster } from '../src/geometry.js'
import { compose, sketch } from '../src/loader.js'
import { onlyBundled } from '../src/local.js'
import { sourceFor } from '../src/source.js'
import { createVariationRegistry } from '../src/variation-registry.js'
import { tianFamily } from '../src/variants.js'

const longer = '天\u{E0100}', shorter = '天'
const lengths = [shorter, longer]
const pairs = ['⿰', '⿱'].flatMap(op => lengths.flatMap(a => lengths.map(b => [op, a, b])))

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

test('only a horizontal pair borrows the short stroke of 規', () => {
  const without = (op, pair, donor) => tianPair(op, pair, [0, -120, 1000, 880], 'regular', new Set([donor]))
  for (const [op, a, b] of pairs) {
    expect(without(op, [a, b], '規') === null).toBe(op === '⿰')
    expect(without(op, [a, b], '不') === null).toBe(a === longer || b === longer)
  }
})

// In all six faces the first stroke ends above row 180 and the second below it.
function edges(mask, start, end) {
  let left = 500, right = 0
  for (let i = start * 500; i < end * 500; i++) {
    if (!mask[i]) continue
    left = Math.min(left, i % 500)
    right = Math.max(right, i % 500)
  }
  return { left, right }
}

function span(mask, start, end) {
  const { left, right } = edges(mask, start, end)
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
    const region = [0, -120, 1000, 880]
    for (const first of [shorter, longer]) for (const second of [shorter, longer]) {
      const pair = tianPair('⿰', [first, second], region, fontStyle)
      const [left, right] = pair.map(group => raster(group, 500))
      const gap = (start, end) => edges(right, start, end).left - edges(left, start, end).right - 1
      for (const [mask, form] of [[left, first], [right, second]]) {
        expect(span(mask, 0, 105) < span(mask, 146, 253)).toBe(form === shorter)
      }
      // Measure the ink. The two feet share horizontal space at different heights.
      expect(left.some((ink, i) => ink && right[i])).toBe(false)
      expect(gap(0, 105)).toBeGreaterThan(5)
      expect(gap(0, 105)).toBeLessThan(42)
      expect(gap(150, 255)).toBeGreaterThan(8)
      expect(gap(150, 255)).toBeLessThan(22)
      // 𭑈 shares a stem below the second bar before it forks. The short
      // stroke bows out as it descends, unlike a compressed full-length 捺.
      const row = y => left.subarray(500 * y, 500 * (y + 1))
      const runs = y => row(y).filter((ink, x, pixels) => ink && !pixels[x - 1]).length
      expect(runs(275)).toBe(1)
      expect(runs(320)).toBe(2)
      const outside = y => row(y).findLastIndex(Boolean)
      expect(outside(360) - outside(310)).toBeGreaterThan(outside(410) - outside(360))
      expect(gap(280, 500)).toBeLessThan(0)
      expect(edges(left, 450, 500).right).toBeLessThan(130)
      expect(edges(right, 450, 500).left).toBeLessThan(225)
    }
    const base = await draw('⿰天天')
    const stacked = await draw('⿱天天')
    const alias = '&GW-u5929-g;'
    for (const a of [shorter, longer, alias]) {
      for (const b of [shorter, longer, alias]) {
        const side = await draw('⿰' + a + b)
        const vertical = await draw('⿱' + a + b)
        expect(side.parts.map(p => p.box)).toEqual(base.parts.map(p => p.box))
        expect(vertical.parts.map(p => p.box)).toEqual(stacked.parts.map(p => p.box))
        if (a === alias || b === alias) {
          const plain = (a + b).replaceAll(alias, shorter)
          expect(side.d).toBe((await draw('⿰' + plain)).d)
          expect(vertical.d).toBe((await draw('⿱' + plain)).d)
        }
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
      const [a, b] = drawing.parts.map(part => part.box)
      if (op === '⿰') {
        expect(a[0]).toBeLessThan(b[0])
        expect(a[0] + a[2]).toBeGreaterThan(b[0])
      } else {
        const gap = b[1] - (a[1] + a[3])
        expect(gap).toBeGreaterThan(0)
        expect(gap).toBeLessThan(40)
      }
      expect(await sketch(source, pair, options)).toHaveLength(2)
    }
  })
}
