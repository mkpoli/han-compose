import { describe, expect, test } from 'bun:test'
import { footOf } from '../src/swept-foot.js'
import { pressedGap, reached } from '../src/compose.js'

const n = 160
/** A mask of the cells `inside(column, row)` answers true for, row 0 at the top. */
const mask = inside => Uint8Array.from({ length: n * n }, (_, i) => Number(inside(i % n, Math.floor(i / n))))
/** A stroke falling from (60, 80) to the lower right, `thick(u)` cells tall at the share `u` from its tip. */
const falling = thick => (c, r) => c >= 60 && Math.abs(r - (80 + 0.6 * (c - 60))) <= thick((n - 1 - c) / 100) / 2
const bar = (c, r) => c < 90 && r >= 56 && r < 64
const sweep = falling(u => 4 + 12 * Math.min(1, u / 0.4)), dot = falling(u => 20 - 14 * u)

describe('the foot of a glyph', () => {
  test('a ㇏ that is a stroke of its own is a foot, a dot is none', () => {
    expect(footOf(mask((c, r) => sweep(c, r) || bar(c, r)))?.start).toBe(60)
    expect(footOf(mask((c, r) => dot(c, r) || bar(c, r)))).toBeNull()
    expect(footOf(mask(sweep))).toBeNull()
    // The upper edge of its own tapered head is no other stroke.
    expect(footOf(mask((c, r) => sweep(c, r) && Math.abs(r - (80 + 0.6 * (c - 60))) <= 0.5 + c - 60))).toBeNull()
  })

  test('a stem within the columns of the tip ends the foot', () => {
    const hook = (c, r) => (r >= 145 && r < 157 && c >= 125) || (c >= 125 && c < 137 && r >= 10 && r < 157) || (c >= 150 && r >= 120 && r < 157)
    const foot = footOf(mask((c, r) => hook(c, r) || (r >= 10 && r < 22 && c >= 60 && c < 137)))
    expect(foot?.start).toBeGreaterThanOrEqual(137)
  })

  test('a stem over a low hook ends the foot, and a closed box has none', () => {
    // 流: a stem no taller than half the glyph, close beside its hook. 口: a bar between two stems.
    const low = (c, r) => (r >= 145 && c >= 125) || (c >= 125 && c < 137 && r >= 85) || (c >= 150 && r >= 115)
    const head = (c, r) => r >= 85 && r < 97 && c >= 60 && c < 137
    expect(footOf(mask((c, r) => low(c, r) || head(c, r)))?.start).toBeGreaterThanOrEqual(137)
    const box = (c, r) => c >= 60 && r >= 97 && (c < 72 || c >= 148 || r < 109 || r >= 148)
    expect(footOf(mask((c, r) => box(c, r) || (r < 97 && c >= 60 && c < 72)))).toBeNull()
  })
})

const box = (x0, y0, x1, y1) => {
  const points = Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1]), ops = ['M', 'L', 'L', 'L'].map(op => [op, 1, false])
  const at = [x0, y0, x1, y1]
  return [{ part: { contours: [{ ops, light: points, heavy: points }], box: at }, source: at, target: at, weight: [0, 0] }]
}

test('a row is as near as the next line brings it', () => {
  // A bar over the head of a stroke: no line holds both, and 40 apart across and 20 down.
  expect(Math.abs(reached(box(100, 500, 400, 540), box(440, 100, 480, 480)) - Math.hypot(40, 20))).toBeLessThan(7)
  expect(reached(box(100, 100, 400, 540), box(380, 100, 480, 480))).toBeLessThanOrEqual(0)
})

test('the foot under the held part is no stroke beside it', () => {
  const outer = [...box(100, 100, 400, 800), ...box(400, 100, 900, 160)]
  expect(Math.abs(pressedGap(outer, box(440, 300, 800, 700)) - 40)).toBeLessThan(5)
})
