import { expect, it } from 'bun:test'
import { keepOpen } from '../src/compose.js'
import { makePart, placed } from '../src/geometry.js'

// Uprights 40 wide and 40 apart whose heavy outline is 30 wider on each side, so that a weight of 1
// shuts every gap between them.
const uprights = (/** @type {number} */ apart, /** @type {boolean} */ foreign) => {
  const contours = [0, 1, 2, 3, 4].map(i => {
    const x = 100 + i * apart
    return { ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]],
      light: Float64Array.from([x, 0, x + 40, 0, x + 40, 800, x, 800]),
      heavy: Float64Array.from([x - 30, 0, x + 70, 0, x + 70, 800, x - 30, 800]), foreign }
  })
  const part = makePart(contours)
  return placed(part, part.box, part.box, 1000, 'glyph', [1, 0.5])
}

it('lowers the weight of a fallback glyph until its counters stay open', () => {
  const dense = uprights(80, true)
  keepOpen(dense)
  expect(dense.weight[0]).toBeGreaterThan(0)
  expect(dense.weight[0]).toBeLessThan(1)
  expect(dense.weight[1]).toBeCloseTo(dense.weight[0] / 2, 6)
})

it('keeps the weight of a fallback glyph with room, of a fixed one, and of a glyph the face draws', () => {
  for (const part of [uprights(200, true), { ...uprights(80, true), fixed: true }, uprights(80, false)]) {
    keepOpen(part)
    expect(part.weight).toEqual([1, 0.5])
  }
})
