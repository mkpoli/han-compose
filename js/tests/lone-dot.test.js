import { expect, test } from 'bun:test'
import { seatLoneDot } from '../src/lone-dot.js'

const region = [0, 0, 900, 900], source = [0, 0, 400, 300], own = { contours: [] }
const drawn = part => part.target
const held = target => [{ target: [0, 0, 900, 900] }, { target, origin: 'host 小', weight: [1, 1] }]

test('a dot that fills the bay of ⿺ is redrawn at the size of a dot, in its own proportions', () => {
  const parts = held([420, 130, 800, 780])
  seatLoneDot(parts, own, source, drawn, region, 2, false)
  const [x0, y0, x1, y1] = parts[1].target
  expect(x1 - x0).toBeCloseTo(207)
  expect((x1 - x0) / (y1 - y0)).toBeCloseTo(4 / 3)
  expect((x0 + x1) / 2).toBeCloseTo(610)
  expect(y1).toBe(780)
  expect(parts[1]).toMatchObject({ part: own, native: 2, fixed: true, weight: [0, 0] })
})

test('a dot drawn as a face draws one is left alone, and none passes the edge of its cell', () => {
  const small = held([600, 600, 800, 780])
  seatLoneDot(small, own, source, drawn, region, 2, true)
  expect(small[1].origin).toBe('host 小')
  const edge = held([780, 100, 900, 800])
  seatLoneDot(edge, own, source, drawn, region, 2, true)
  expect(edge[1].target[2]).toBeLessThanOrEqual(900)
})
