import { expect, it } from 'bun:test'
import { partOf } from '../src/geometry.js'

const pack = (/** @type {number[]} */ values) => Buffer.from(Int16Array.from(values, v => v * 4).buffer).toString('base64')

/** A 400-unit square whose heavy outline is 20 wider all round, with `extra` light points and their
 *  heavy places after its top left corner. */
const square = (/** @type {number[][]} */ extra) => {
  const light = [[500, 100], [500, 500], [100, 500], ...extra.map(p => p.slice(0, 2)), [100, 100]].flat()
  const heavy = [[520, 80], [520, 520], [80, 520], ...extra.map(p => p.slice(2)), [80, 80]].flat()
  const ops = 'M' + 'L'.repeat(light.length / 2 - 1)
  return partOf({ b: [100, 100, 500, 500], p: [[ops, pack(light), pack(heavy.map((v, i) => v - light[i]))]], w: [80, 20] }).contours[0]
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
