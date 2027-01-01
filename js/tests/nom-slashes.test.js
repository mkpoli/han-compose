import { describe, expect, it } from 'bun:test'
import { containsSpecimen, specimenFor, specimenParts } from '../src/specimen-parts.js'

const tree = ['⿴', '𰀪', '⺀']
const keyOf = node => Array.isArray(node) ? node.map(keyOf).join('') : node
const boxGlyph = (l, b, r, t) => ({
  box: [l, b, r, t],
  contours: [{
    ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]],
    light: Float64Array.from([l, b, r, b, r, t, l, t]),
    heavy: Float64Array.from([l - 15, b - 15, r + 15, b - 15, r + 15, t + 15, l - 15, t + 15]),
    width: [50, 45],
  }],
})

describe('⿴𰀪⺀ (𫜵) six-face Nôm slash enclosure', () => {
  const allStyles = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']

  it('registers all six faces for ⿴𰀪⺀', () => {
    for (const style of allStyles) {
      expect(containsSpecimen('⿴𰀪⺀', style)).toBe(true)
      expect(specimenFor(tree, style, keyOf)).toHaveLength(2)
    }
  })

  it('builds two editable operands (slashes and detached dots) for FangSong and Regular', () => {
    for (const style of ['fangsong', 'regular']) {
      const composer = {
        fontStyle: style,
        C: { face: [50, -100, 950, 820] },
        excluded: () => false,
        glyphRecord: () => null,
        glyph: ch => ['㇒', '丿', '丶'].includes(ch) ? boxGlyph(100, 0, 900, 800) : null,
      }
      const parts = specimenParts(composer, tree, [0, -120, 1000, 880], keyOf)
      expect(parts).toHaveLength(2)
      expect(parts[0].origin).toBe('components ㇒㇒')
      expect(parts[1].origin).toBe('components 丶丶')
      // Dots stay cleanly inside the outer slash envelope.
      expect(parts[1].target[0]).toBeGreaterThan(parts[0].target[0] + 100)
      expect(parts[1].target[2]).toBeLessThan(parts[0].target[2] - 150)
    }
  })

  it('honours donor exclusion', () => {
    const composer = {
      fontStyle: 'fangsong',
      excluded: ch => ch === '丶',
      glyphRecord: () => null,
      glyph: () => boxGlyph(100, 0, 900, 800),
    }
    expect(specimenParts(composer, tree, [0, -120, 1000, 880], keyOf)).toBeNull()
  })
})
