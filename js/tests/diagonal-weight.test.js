import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { groupRings, partInk, partOf, placed, pointsBox, union } from '../src/geometry.js'
import { constants } from './fixtures/small-export.js'
import faces from './fixtures/diagonal-weight.json' with { type: 'json' }

// Intersect the outlines with a line through (x, y) in direction (1, -slope).
// Return signed distances along the line, in units of a 1000-unit em.
function crossings(rings, x, y, slope) {
  const hits = []
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      const a = ring[j + 1] - y + slope * (ring[j] - x)
      const b = ring[i + 1] - y + slope * (ring[i] - x)
      if ((a > 0) === (b > 0)) continue
      const dx = ring[j] - x + (ring[i] - ring[j]) * a / (a - b)
      hits.push(dx * Math.hypot(1, slope))
    }
  }
  return hits.sort((a, b) => a - b)
}

// Track the left falling stroke between two horizontal scans, then measure
// across its local normal so narrowing the glyph can change the stroke angle.
function thickness(rings, y) {
  const center = height => {
    const [left, right] = crossings(rings, 0, height, 0)
    return (left + right) / 2
  }
  const mid = center(y)
  const slope = (center(y + 12) - center(y - 12)) / 24
  const hits = crossings(rings, mid, y, slope)
  return hits.find(x => x > 0) - hits.findLast(x => x < 0)
}

// One native outline at three widths isolates the weight calculation from donor
// selection. The sample heights avoid junctions and tips in each face. The
// fixture records the six f7 font exports listed in docs/licensing.md.
for (const [fontStyle, face] of Object.entries(faces)) {
  const manifest = { constants: { ...constants, ...face.constants }, weighted: true, spelled: [] }
  for (const [char, { glyph, widths, y }] of Object.entries(face.samples)) {
    test(fontStyle + ' ' + char + ' falling stroke at full, three-quarter and half width', () => {
      const composer = new Composer({ manifest }, { fontStyle })
      const shape = partOf(glyph)
      let originalWidth
      const measured = [1, 0.75, 0.5].map(scale => {
        const half = 500 * scale
        const p = placed(shape, [0, -120, 1000, 880], [500 - half, -120, 500 + half, 880], partInk(shape), 'glyph ' + char)
        composer.balance([p])
        const rings = groupRings([p], 48)
        const [left, , right] = union(rings.map(pointsBox))
        if (scale === 1) originalWidth = right - left
        // Allow ink to extend past the scaled box as the stroke gains weight.
        expect(Math.abs((right - left) / originalWidth - scale)).toBeLessThan(0.07)
        return thickness(rings, y)
      })
      // Retain the measured baseline while allowing narrower parts to recover
      // weight up to the original thickness. A unit covers rounding of the cuts.
      expect(Math.abs(measured[0] - widths[0])).toBeLessThan(1)
      for (const i of [1, 2]) {
        expect(measured[i]).toBeGreaterThan(widths[i] - 1)
        expect(measured[i]).toBeLessThan(widths[0] + 1)
      }
    })
  }
}
