import { expect, it } from 'bun:test'
import { componentDrawing, componentParts, isAtomicForm, isComponentForm } from '../src/component-forms.js'
import constants from '../src/constants.json' with { type: 'json' }
import { EM_BOX, raster } from '../src/geometry.js'

const FACES = ['regular', 'pen-writing', 'woodblock', 'serif', 'fangsong', 'sans']

it('provides ㇯巫丨 (巫 without its central vertical) across all six faces', () => {
  for (const style of FACES) {
    expect(isComponentForm('㇯巫丨', style)).toBe(true)
    expect(isAtomicForm('㇯巫丨', style)).toBe(true)
    expect(isComponentForm('⿱一丛', style)).toBe(false)
    expect(componentDrawing('㇯巫丨', style)?.d).toMatch(/^M/)

    const parts = componentParts('㇯巫丨', constants.face, style, true)
    expect(parts?.length).toBe(1)
    const [glyph] = parts

    // Root placement fills the face region identically to native 巫.
    for (let i = 0; i < 4; i++) expect(glyph.target[i]).toBeCloseTo(constants.face[i], 4)

    // No central vertical stem connects the upper bar to the lower bar.
    const size = 200
    const mask = raster(parts, size)
    const cx = Math.floor(size / 2)
    const yTop = Math.floor((EM_BOX[3] - (glyph.target[3] - 0.18 * (glyph.target[3] - glyph.target[1]))) / (EM_BOX[3] - EM_BOX[1]) * size)
    const yBot = Math.floor((EM_BOX[3] - (glyph.target[1] + 0.18 * (glyph.target[3] - glyph.target[1]))) / (EM_BOX[3] - EM_BOX[1]) * size)
    let centerInk = 0
    for (let y = yTop; y < yBot; y++) {
      for (let x = cx - 2; x <= cx + 2; x++) centerInk += mask[y * size + x]
    }
    expect(centerInk).toBe(0)

    // Sans and Serif carry distinct light and heavy VF masters.
    if (style === 'sans' || style === 'serif') {
      const hasHeavyDelta = glyph.part.contours.some(c =>
        c.light.some((v, i) => Math.abs(v - c.heavy[i]) > 1))
      expect(hasHeavyDelta).toBe(true)
    }

    // Excluding donor 巫 disables the form so the composer falls back cleanly.
    expect(componentParts('㇯巫丨', constants.face, style, true, new Set(['巫']))).toBeNull()
  }
})

it('fits nested ㇯巫丨 into the caller region', () => {
  const nested = [420, 0, 920, 800]
  for (const style of FACES) {
    const parts = componentParts('㇯巫丨', nested, style, false)
    expect(parts?.length).toBe(1)
    for (let i = 0; i < 4; i++) expect(parts[0].target[i]).toBeCloseTo(nested[i], 4)
  }
})
