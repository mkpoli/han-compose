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

  test('a foot level as far as its stem is one where the stroke rises past it, a bar is none', () => {
    const level = (c, r) => c >= 60 && r >= 140 && r < 150, stem = (c, r) => c >= 80 && c < 92 && r >= 20 && r < 150
    // 足: the ㇏ climbs to its head left of the stem. 土: the bar goes on level.
    const climbs = (c, r) => c >= 40 && c < 80 && r >= 100 + (c - 40) && r < 110 + (c - 40)
    expect(footOf(mask((c, r) => (level(c, r) && c >= 80) || stem(c, r) || climbs(c, r)))?.start).toBeGreaterThanOrEqual(92)
    expect(footOf(mask((c, r) => level(c, r) || stem(c, r)))).toBeNull()
    expect(footOf(mask((c, r) => (level(c, r) && c >= 80) || stem(c, r)))).toBeNull()
    // A stroke that stands apart above the bar is none of it.
    const apart = (c, r) => c >= 20 && c < 60 && r >= 120 && r < 130
    expect(footOf(mask((c, r) => level(c, r) || stem(c, r) || apart(c, r)))).toBeNull()
    const below = (c, r) => (c >= 92 && r >= 140 && r < 150) || (c >= 80 && c < 92 && r >= 140) || (c >= 40 && c < 80 && r >= 120 && r < 130)
    expect(footOf(mask(below))).toBeNull()
  })

  test('a hairline that breaks off at the tip is passed over, a wider break is not', () => {
    const broken = (from, to) => footOf(mask((c, r) => bar(c, r) || (sweep(c, r) && (c < from || c > to))))
    expect(broken(158, 158)?.tip).toBe(157)
    expect(broken(157, 158)?.start).toBe(60)
    expect(broken(155, 158)).toBeNull()
    expect(broken(140, 140)).toBeNull()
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
