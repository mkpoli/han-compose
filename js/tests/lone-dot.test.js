import { expect, test } from 'bun:test'
import { SEAT_GRID, SHAPE_GRID, dotSeat, holdsDot, narrowed, seatLoneDot, squeezed, touching, wellSeated } from '../src/lone-dot.js'

const region = [0, 0, 900, 900], source = [0, 0, 400, 300], own = { contours: [] }
const shape = new Uint8Array(SHAPE_GRID ** 2).fill(1)
/** Ink over the cell from the shares given of its width and of its height, from the top. */
const ink = (x0, y0, x1, y1) => Uint8Array.from({ length: SEAT_GRID ** 2 }, (_, i) => {
  const x = (i % SEAT_GRID + 0.5) / SEAT_GRID, y = (Math.floor(i / SEAT_GRID) + 0.5) / SEAT_GRID
  return Number(x > x0 && x < x1 && y > y0 && y < y1)
})
const middle = ([x0, y0, x1, y1]) => [(x0 + x1) / 1800, (y0 + y1) / 1800]

test('a dot keeps its size and its proportions and stands where its operator says', () => {
  for (const [op, x, y] of [['⿺', 0.78, 0.82], ['⿸', 0.74, 0.26], ['⿹', 0.26, 0.26]]) {
    const seat = dotSeat(op, ink(0, 0, 0, 0), shape, source, region)
    expect(seat[2] - seat[0]).toBeCloseTo(207)
    expect((seat[2] - seat[0]) / (seat[3] - seat[1])).toBeCloseTo(4 / 3)
    expect(Math.abs(middle(seat)[0] - x)).toBeLessThan(0.02)
    expect(Math.abs(middle(seat)[1] - y)).toBeLessThan(0.02)
  }
  expect(holdsDot('⿵')).toBe(false)
})

test('a dot gives way to the ink beside it, and finds no place in a full cell', () => {
  const post = ink(0.6, 0, 0.7, 1), seat = dotSeat('⿺', post, shape, source, region)
  expect(seat[0]).toBeGreaterThan(630)
  expect(seat[2]).toBeLessThanOrEqual(900)
  expect(dotSeat('⿺', ink(0, 0, 1, 1), shape, source, region)).toBeNull()
})

test('a dot drawn as a face draws one is left alone, one that fills its bay or touches is not', () => {
  expect(wellSeated('⿺', [600, 600, 800, 780], region)).toBe(true)
  expect(wellSeated('⿺', [420, 130, 800, 780], region)).toBe(false)
  expect(wellSeated('⿸', [600, 600, 800, 780], region)).toBe(false)
  expect(touching(ink(0, 0, 0.5, 1), ink(0.51, 0.4, 0.6, 0.6))).toBe(true)
  expect(touching(ink(0, 0, 0.5, 1), ink(0.6, 0.4, 0.7, 0.6))).toBe(false)
})

test('a part squeezed beside its dot is known by the size it has alone, and narrowed on the dot side only', () => {
  expect(squeezed([0, 0, 600, 900], [0, 0, 900, 900])).toBe(true)
  expect(squeezed([0, 0, 860, 900], [0, 0, 900, 900])).toBe(false)
  expect(narrowed('⿺', region, 0.8).map(Math.round)).toEqual([0, 0, 720, 900])
  expect(narrowed('⿹', region, 0.8).map(Math.round)).toEqual([180, 0, 900, 900])
})

test('the dot is drawn from the face own, a brush one unbalanced', () => {
  const dot = { target: [0, 0, 900, 900], origin: 'host 小', weight: [1, 1] }
  seatLoneDot(dot, own, source, [1, 2, 3, 4], 2, false)
  expect(dot).toMatchObject({ part: own, target: [1, 2, 3, 4], native: 2, fixed: true, weight: [0, 0], origin: 'glyph 丶' })
})
