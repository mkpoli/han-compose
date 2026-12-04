import { expect, test } from 'bun:test'
import { composerPreview } from '../src/index.js'
import { fill, pathRings } from '../src/geometry.js'
import { rateDrawing } from '../src/rate-drawing.js'
import { selectYao, yaoOccurrences } from '../src/yao-occurrences.js'
import { u26201Forms } from '../src/yao-forms.js'

test('𳅀 keeps its whole-glyph 率 drawing under both numbered spellings in every face', async () => {
  const [site] = yaoOccurrences('𳅀')
  for (const fontStyle of ['sans', 'serif', 'regular', 'fangsong', 'pen-writing', 'woodblock']) {
    const draw = composerPreview({ base: '', separate: true, fontStyle })
    const paths = new Set()
    for (const form of u26201Forms) {
      const ids = selectYao('𳅀', site.path, form.id)
      const result = await draw(ids)
      expect(result.parts).toHaveLength(1)
      expect((await draw(ids.replace('{11}', '&X-00011;'))).d).toBe(result.d)
      paths.add(result.d)
    }
    expect(paths.size).toBe(3)
  }
})

test('woodblock returning 幺 preserves the upper vertical stem of 十 in 率', () => {
  const d = rateDrawing('⿳亠⿴{11}&VR-5E7A-03;十', 'woodblock')
  expect(d).toBeTruthy()
  const box = [0, -120, 1000, 880]
  const size = 200
  const mask = fill(pathRings(/** @type {string} */ (d), 12), size, box)
  for (const [x, y] of [[500, 231], [500, 251], [500, 280]]) {
    const gx = Math.floor(((x - box[0]) / (box[2] - box[0])) * size)
    const gy = Math.floor(((y - box[1]) / (box[3] - box[1])) * size)
    expect(mask[gy * size + gx]).toBe(1)
  }
})
