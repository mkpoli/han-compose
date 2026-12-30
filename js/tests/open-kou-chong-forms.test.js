// 𭕿 is 䖝 without the upper bar of its 口. Four faces have no glyph of it and draw it from their own 䖝.
import { expect, it } from 'bun:test'
import { componentParts, isComponentForm, isNativeForm } from '../src/component-forms.js'
import constants from '../src/constants.json' with { type: 'json' }
import { EM_BOX, raster } from '../src/geometry.js'

const CUT = { woodblock: '䖝', fangsong: '虱', regular: '䖝', 'pen-writing': '䖝' }

it('draws 𭕿 from the 䖝 of the four faces that lack it', () => {
  for (const [style, donor] of Object.entries(CUT)) {
    const parts = componentParts('𭕿', constants.face, style, true)
    expect(parts?.length).toBe(1)
    for (let i = 0; i < 4; i++) expect(parts[0].target[i]).toBeCloseTo(constants.face[i], 4)
    expect(componentParts('𭕿', constants.face, style, true, new Set([donor]))).toBeNull()
    // Native, so that the export's own description of 𭕿 draws it where the donor is left out.
    expect(isNativeForm('𭕿', style)).toBe(true)

    // Beside the central stem a column meets the top stroke, the lower bar of 口 and the base, and no upper bar.
    const size = 400, mask = raster(parts, size)
    const [x0, , x1] = parts[0].target
    for (const share of [0.32, 0.64]) {
      const x = Math.floor((x0 + share * (x1 - x0) - EM_BOX[0]) / (EM_BOX[2] - EM_BOX[0]) * size)
      let runs = 0
      for (let y = 1; y < size; y++) if (mask[y * size + x] && !mask[(y - 1) * size + x]) runs++
      expect([style, share, runs]).toEqual([style, share, 3])
    }
  }
})

it('leaves 𭕿 to the glyph in the faces that have one', () => {
  for (const style of ['sans', 'serif']) expect(isComponentForm('𭕿', style)).toBe(false)
})
