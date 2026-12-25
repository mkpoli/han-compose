import { describe, expect, test } from 'bun:test'
import { fill } from '../src/geometry.js'
import { footLine, footMap } from '../src/foot-line.js'
import { footOf } from '../src/swept-foot.js'

// A stroke 60 thick falling at 35° from a stem to the lower right corner of the em, its end cut square.
const THICK = 60,
  SLOPE = Math.tan((35 * Math.PI) / 180),
  COS = Math.cos((35 * Math.PI) / 180)
const top = (x) => 560 - (x - 300) * SLOPE,
  tall = THICK / COS
const cut = 1000 - THICK * COS * SLOPE
const xs = Array.from({ length: 71 }, (_, i) => 300 + ((cut - 300) * i) / 70)
const stroke = [
  ...xs.map((x) => [x, top(x)]),
  [1000, top(1000)],
  ...xs.map((x) => [x, top(x) - tall]).reverse()
]
const low = Math.min(...stroke.map((p) => p[1])),
  stem = [
    [300, low],
    [360, low],
    [360, 620],
    [300, 620]
  ],
  box = [300, low, 1000, 620],
  n = 160
const mask = fill([stroke.flat(), stem.flat()], n, box)
const redrawn = (style) => {
  const foot = footOf(mask),
    spine = footLine([stroke.flat(), stem.flat()], foot, mask, box, [700 / n, (620 - low) / n], style)
  const points = stroke.filter(([x]) => x > spine.turn),
    press = (x) => x * 0.5
  const map = footMap(spine, { press: (x, y) => [press(x), y], pressed: 0.5, out: press, points, style })
  return { spine, map, points }
}

describe('a foot redrawn along its centre line', () => {
  test('keeps its weight and its reach, and runs out level', () => {
    const { spine, map, points } = redrawn('sans')
    const drawn = points.map(([x, y]) => map(x, y))
    expect(Math.max(...drawn.map((p) => p[0]))).toBeCloseTo(1000, 0)
    expect(Math.min(...drawn.map((p) => p[1]))).toBeGreaterThan(low)
    for (let x = spine.turn + 2.5 * THICK; x < 930; x += 20) {
      // The two points across the stroke from each other.
      const [ax, ay] = map(x, top(x)),
        [bx, by] = map(x - THICK * SLOPE * COS, top(x) - THICK * COS)
      expect(Math.abs(Math.hypot(ax - bx, ay - by) - THICK)).toBeLessThan(2)
    }
    // Bent evenly from its own slope to level at the tip.
    const slopes = [500, 600, 700, 800, 900, 940].map((x) => {
      const [ax, ay] = map(x, top(x)),
        [bx, by] = map(x + 20, top(x + 20))
      return (by - ay) / (bx - ax)
    })
    for (let i = 1; i < slopes.length; i++) expect(slopes[i]).toBeGreaterThan(slopes[i - 1])
    expect(Math.abs(slopes.at(-1))).toBeLessThan(0.06)
  })

  test('runs straight to its toe in a face that draws one', () => {
    const { map } = redrawn('regular')
    const [ax, ay] = map(800, top(800)),
      [bx, by] = map(900, top(900))
    expect((by - ay) / (bx - ax)).toBeLessThan(-0.1)
  })
})
