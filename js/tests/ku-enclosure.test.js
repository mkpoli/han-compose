import { describe, expect, it } from 'bun:test'
import { kuEnclosureDonors, kuEnclosureParts, kuRows } from '../src/component-fixes.js'

const boxGlyph = (l, b, r, t, reverse = false) => {
  const light = Float64Array.from(reverse ? [l, b, l, t, r, t, r, b] : [l, b, r, b, r, t, l, t])
  const d = 15
  const heavy = Float64Array.from(reverse
    ? [l - d, b - d, l - d, t + d, r + d, t + d, r + d, b - d]
    : [l - d, b - d, r + d, b - d, r + d, t + d, l - d, t + d])
  return {
    box: [l, b, r, t],
    contours: [{ ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light, heavy, width: [50, 45] }],
  }
}

describe('⿸庫𠮟 six-face enclosure with 口匕', () => {
  const staticStyles = ['woodblock', 'fangsong', 'regular', 'pen-writing']

  it('preloads 广, 車, 口, 匕 (not 七) for the four static faces and leaves Sans/Serif untouched', () => {
    for (const style of staticStyles) {
      expect(kuEnclosureDonors('⿸庫𠮟', style)).toEqual(['广', '車', '口', '匕'])
    }
    expect(kuEnclosureDonors('⿸庫𠮟', 'sans')).toEqual([])
    expect(kuEnclosureDonors('⿸庫𠮟', 'serif')).toEqual([])
    expect(kuEnclosureDonors('⿸庫叱', 'fangsong')).toEqual([])
  })

  it('builds two editor operands (庫 广車 and 𠮟 口匕) across all four static faces at root and nested regions', () => {
    for (const style of staticStyles) {
      const composer = {
        fontStyle: style,
        excluded: () => false,
        ink: () => 1000,
        glyph: ch => ['广', '車', '口', '匕'].includes(ch) ? boxGlyph(100, 0, 900, 800, style === 'pen-writing') : null,
      }
      const rootParts = kuEnclosureParts(composer, '⿸庫𠮟', [0, -120, 1000, 880])
      expect(rootParts).toHaveLength(2)
      expect(rootParts.map(p => p.origin)).toEqual(['庫 广車', '𠮟 口匕'])
      const [cover, car, foot] = kuRows([0, -120, 1000, 880], style)
      // 車 stays strictly above 口匕, and both fit inside 广.
      expect(car[1]).toBeGreaterThan(foot[3])
      expect(cover[3]).toBeGreaterThan(car[3])
      // Nested region maps cleanly into its sub-box.
      const nested = kuEnclosureParts(composer, '⿸庫𠮟', [500, 0, 950, 800])
      expect(nested).toHaveLength(2)
      expect(nested[1].target[0]).toBeGreaterThan(500)
      expect(nested[1].target[2]).toBeLessThanOrEqual(960)
    }
  })

  it('honours donor exclusion and missing glyphs', () => {
    for (const excludedChar of ['庫', '广', '車', '𠮟', '口', '匕']) {
      const composer = {
        fontStyle: 'woodblock',
        excluded: ch => ch === excludedChar,
        ink: () => 1000,
        glyph: () => boxGlyph(100, 0, 900, 800),
      }
      expect(kuEnclosureParts(composer, '⿸庫𠮟', [0, -120, 1000, 880])).toBeNull()
    }
    const missing = {
      fontStyle: 'fangsong',
      excluded: () => false,
      ink: () => 1000,
      glyph: ch => ch === '匕' ? null : boxGlyph(100, 0, 900, 800),
    }
    expect(kuEnclosureParts(missing, '⿸庫𠮟', [0, -120, 1000, 880])).toBeNull()
  })
})
