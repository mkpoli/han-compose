import { describe, expect, test } from 'bun:test'
import { footOf } from '../src/swept-foot.js'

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

  test('a known flat foot still needs a stem or crossing', () => {
    const flat = (c, r) => c >= 60 && r >= 140 && r < 150
    const joined = mask((c, r) => flat(c, r) || (c >= 60 && c < 80 && r >= 20 && r < 150))
    expect(footOf(joined)).toBeNull()
    expect(footOf(joined, true)?.start).toBeGreaterThanOrEqual(80)
    expect(footOf(mask(flat), true)).toBeNull()
  })
})
