import { expect, test } from 'bun:test'
import { componentParts } from '../src/component-forms.js'
import { raster } from '../src/geometry.js'
import { compose, sketch } from '../src/loader.js'
import { onlyBundled } from '../src/local.js'
import { sourceFor } from '../src/source.js'
import { createVariationRegistry } from '../src/variation-registry.js'
import { tianFamily } from '../src/variants.js'

const longer = '天\u{E0100}', shorter = '&GW-u5929-g;'
const pair = '⿰' + longer + shorter

test('selects each 天 independently and reopens its exact spelling', () => {
  const registry = createVariationRegistry([tianFamily])
  const left = registry.select('⿰天天', [0], tianFamily.id, 'longer')
  expect(registry.select(left, [1], tianFamily.id, 'shorter')).toBe(pair)
  expect(registry.at(pair, [0])[0].forms[0].text).toBe(longer)
  expect(registry.at(pair, [1])[0].forms[0].text).toBe(shorter)
  expect(registry.select(pair, [1], tianFamily.id, 'longer')).toBe('⿰' + longer + longer)
  expect(registry.familiesFor('天\u{E0101}')).toEqual([])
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
    expect(componentParts('天', undefined, fontStyle)).toBeNull()
  })

  test(`both 天 spellings draw as single leaves offline in ${fontStyle}`, async () => {
    for (const separate of [false, true]) {
      const options = { fontStyle, separate }
      expect(onlyBundled(pair, separate, false, fontStyle)).toBe(true)
      const source = sourceFor(pair, options)
      const drawing = await compose(source, pair, options)
      expect(drawing.parts).toHaveLength(2)
      expect(drawing.origins[0]).toEndWith(longer)
      expect(drawing.origins[1]).toEndWith(shorter)
      expect(await sketch(source, pair, options)).toHaveLength(2)
    }
  })
}
