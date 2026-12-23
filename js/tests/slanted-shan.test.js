import { describe, expect, it } from 'bun:test'
import { componentDrawing, componentParts, isAtomicForm, isComponentForm } from '../src/component-forms.js'
import constants from '../src/constants.json' with { type: 'json' }

const FACES = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']

describe('slanted 山 (斜山) component variant', () => {
  for (const style of FACES) {
    it(`provides ㇯屿与 and ㇯岐支 across ${style}`, () => {
      for (const spelling of ['㇯屿与', '㇯岐支']) {
        expect(isComponentForm(spelling, style)).toBe(true)
        expect(isAtomicForm(spelling, style)).toBe(true)
        expect(componentDrawing(spelling, style)?.d).toMatch(/^M/)

        const rootParts = componentParts(spelling, constants.face, style, true)
        expect(rootParts?.length).toBe(1)
        const [glyph] = rootParts
        // Root form stays centered with left-radical proportions rather than stretching full width.
        expect(glyph.target[2] - glyph.target[0]).toBeLessThan(700)
        expect(glyph.target[0]).toBeGreaterThan(150)

        // Nested form fills the caller region cleanly.
        const nested = [40, 0, 420, 420]
        const nestedParts = componentParts(spelling, nested, style, false)
        expect(nestedParts?.length).toBe(1)
        for (let i = 0; i < 4; i++) expect(nestedParts[0].target[i]).toBeCloseTo(nested[i], 4)

        // Sans and Serif carry distinct light and heavy VF masters.
        if (style === 'sans' || style === 'serif') {
          const hasHeavyDelta = glyph.part.contours.some(c =>
            c.light.some((v, i) => Math.abs(v - c.heavy[i]) > 1))
          expect(hasHeavyDelta).toBe(true)
        }

        // Excluding the face's donor disables the form so the composer falls back cleanly.
        const donor = style === 'sans' || style === 'serif' ? '屿' : '岐'
        expect(componentParts(spelling, constants.face, style, true, new Set([donor]))).toBeNull()
      }
    })
  }
})
