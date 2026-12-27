import { describe, expect, test } from 'bun:test'
import { footOf, sweptFoot } from '../src/swept-foot.js'
import { drawnBox, drawnContours, fill, groupRings, partOf, placed } from '../src/geometry.js'
import { constants } from './fixtures/small-export.js'
// Nôm Na Tống 5.20, Vietnamese Nôm Preservation Foundation, MIT.
// https://composer.glyphatlas.org/bb670569f8ae-woodblock-compose-layout-v4-woodblock-f7/g/90/9091.json
import woodblockJie from './fixtures/woodblock-jie.json' with { type: 'json' }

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

  test('a hairline missing near the tip restarts at the next ink column', () => {
    for (const gap of [1, 2]) {
      const broken = mask((c, r) => bar(c, r) || (sweep(c, r) && (c === 159 || c < 159 - gap)))
      const foot = footOf(broken)
      expect(foot?.start).toBe(60)
      expect(foot?.tip).toBe(158 - gap)
      expect(foot?.cells[134 * n + 150]).toBe(1)
    }
  })

  test('the restart cannot cross a wide gap or a break farther from the tip', () => {
    for (const [left, right] of [[156, 158], [140, 140], [140, 158]]) {
      expect(footOf(mask((c, r) => bar(c, r) || (sweep(c, r) && (c < left || c > right))))).toBeNull()
    }
  })

  test('a level foot must be long, low and joined to a stem', () => {
    const flat = (start, top, stem) => mask((c, r) => (c >= start && r >= top && r < top + 8)
      || (stem && c >= start && c < start + 10 && r >= 20 && r < top + 8))
    expect(footOf(flat(60, 145, true))).not.toBeNull()
    expect(footOf(flat(60, 145, false))).toBeNull()
    expect(footOf(flat(60, 110, true))).toBeNull()
    expect(footOf(flat(120, 145, true))).toBeNull()
  })

  test('Woodblock 疌 narrows above its foot', () => {
    const part = partOf(woodblockJie), p = placed(part, part.box, part.box, 400, 'glyph 疌')
    const foot = footOf(fill(groupRings([p]), n, drawnBox(p)))
    expect(foot).not.toBeNull()
    const swept = sweptFoot(p, 450, constants)
    expect(swept).not.toBeNull()
    const upper = swept.flatMap(p => drawnContours(p).flatMap(points =>
      Array.from(points).filter((_, i) => i % 2 === 0 && points[i + 1] > 250)))
    expect(Math.max(...upper)).toBeCloseTo(450, 6)
    expect(drawnBox(swept.at(-1))[0]).toBeCloseTo(drawnBox(p)[0], 6)
    expect(drawnBox(swept.at(-1))[1]).toBeCloseTo(drawnBox(p)[1], 6)
    expect(drawnBox(swept.at(-1))[3]).toBeCloseTo(drawnBox(p)[3], 6)
    expect(drawnBox(swept.at(-1))[2]).toBeCloseTo(drawnBox(p)[2], 6)
  })
})
