import { expect, it } from 'bun:test'
import { partOf } from '../src/geometry.js'

const pack = (/** @type {number[]} */ values) => Buffer.from(Int16Array.from(values, v => v * 4).buffer).toString('base64')

const contour = (/** @type {number[][]} */ light, /** @type {number[][]} */ heavy) => {
  const l = light.flat(), h = heavy.flat()
  return partOf({ b: [100, 100, 500, 500], p: [['M' + 'L'.repeat(light.length - 1), pack(l), pack(h.map((v, i) => v - l[i]))]], w: [80, 20] }).contours[0]
}

/** A 400-unit square whose heavy outline is 20 wider all round, with `extra` light points and their
 *  heavy places after its top left corner. */
const square = (/** @type {number[][]} */ extra) => {
  const light = [[500, 100], [500, 500], [100, 500], ...extra.map(p => p.slice(0, 2)), [100, 100]]
  return contour(light, [[520, 80], [520, 520], [80, 520], ...extra.map(p => p.slice(2)), [80, 80]])
}

it('gathers a tiny loop at a corner onto the corner in both weights', () => {
  const { ops, light, heavy } = square([[100, 501, 120, 521], [98, 501, 50, 521], [100, 500, 80, 480]])
  expect(ops).toHaveLength(7)
  for (const i of [2, 3, 4, 5]) {
    expect([light[2 * i], light[2 * i + 1]]).toEqual([100, 500])
    expect(heavy[2 * i]).toBeCloseTo(80, 6)
    expect(heavy[2 * i + 1]).toBeCloseTo(520, 6)
  }
})

it('leaves a narrow blunt end as it is drawn', () => {
  const { light, heavy } = square([[98, 498, 60, 500]])
  expect([...light.slice(4, 8)]).toEqual([100, 500, 98, 498])
  expect([...heavy.slice(4, 8)]).toEqual([80, 520, 60, 500])
})

it('gathers a loop where the contour starts or closes', () => {
  const start = contour([[100, 500], [100, 501], [98, 501], [100, 500], [100, 100], [500, 100], [500, 500]],
    [[80, 520], [120, 521], [50, 521], [80, 480], [80, 80], [520, 80], [520, 520]])
  const close = contour([[100, 500], [100, 100], [500, 100], [500, 500], [100, 500], [100, 501], [100, 500]],
    [[80, 520], [80, 80], [520, 80], [520, 520], [80, 520], [120, 521], [80, 480]])
  for (const [{ light, heavy }, points] of /** @type {const} */ ([[start, [0, 1, 2, 3]], [close, [0, 4, 5, 6]]])) {
    for (const i of points) {
      expect([light[2 * i], light[2 * i + 1]]).toEqual([100, 500])
      expect(heavy[2 * i]).toBeCloseTo(80, 6)
      expect(heavy[2 * i + 1]).toBeCloseTo(520, 6)
    }
  }
})

it('leaves a loop whole on a nearly straight edge', () => {
  const light = [[500, 500], [100, 500], [100, 501], [98, 501], [100, 500], [-300, 501]]
  expect([...contour(light, [[520, 520], [80, 520], [120, 521], [50, 521], [80, 480], [-320, 521]]).light]).toEqual(light.flat())
})

it('leaves a loop that runs through the start of the contour', () => {
  const light = [[100.5, 500.5], [99, 501], [100, 500], [100, 100], [500, 100], [500, 500], [100, 500]]
  expect([...contour(light, [[120, 521], [50, 521], [80, 480], [80, 80], [520, 80], [520, 520], [80, 520]]).light]).toEqual(light.flat())
})
