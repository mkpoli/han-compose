import { expect, test } from 'bun:test'
import { composerPreview } from '../src/index.js'
import { fill, pathRings, placed, svgPath, windingOf } from '../src/geometry.js'
import { rateDrawing, ratePart } from '../src/rate-drawing.js'
import { yaoPart } from '../src/u26201-part.js'
import penDesign from '../src/yao-pen.json' with { type: 'json' }
import { selectYao, yaoOccurrences } from '../src/yao-occurrences.js'
import { u26201Forms } from '../src/yao-forms.js'
import rateCatalogue from '../data/rate-forms/catalogue.json' with { type: 'json' }

test('Sans 率 preserves its surround and lower strokes across all four explicit 幺 forms', () => {
  for (const template of ['⿳亠⿴{11}幺十', '⿳亠⿴&X-00011;幺十', rateCatalogue.shapes['cn-strokes']]) {
    const parts = ['folded', 'detached', 'folded-returning', 'returning'].map(id => ratePart(template.replace('幺', u26201Forms.find(form => form.id === id).text), 'sans'))
    const surround = part => [...part.contours.slice(0, 4), ...part.contours.slice(-4)]
    const lower = part => fill(pathRings(svgPath([placed(part, part.box, part.box, 0, '')]), 16), 256, [0, -120, 1000, 410])
    for (const part of parts) {
      expect(part.box).toEqual(parts[0].box)
      expect(surround(part)).toEqual(surround(parts[0]))
      expect(lower(part)).toEqual(lower(parts[0]))
    }
    for (const part of parts.slice(2)) expect(part.contours.at(-5).ops.map(op => op[0])).toEqual(['M', 'L', 'L', 'L'])
    expect(new Set(parts.map(p => svgPath([placed(p, p.box, p.box, 0, '')]))).size).toBe(4)
  }
})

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
    expect(paths.size).toBe(4)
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
    const gy = Math.floor(((box[3] - y) / (box[3] - box[1])) * size)
    expect(mask[gy * size + gx]).toBe(1)
  }
})

test('all six faces use distinct CCW returning 幺 outlines in standalone and 率 hosts', () => {
  const faces = ['serif', 'pen-writing', 'sans', 'fangsong', 'regular', 'woodblock']
  for (const formId of ['returning', 'folded-returning']) {
    const standalone = new Set()
    const ratePaths = new Set()
    const token = formId === 'returning' ? '&VR-5E7A-03;' : '&VR-5E7A-04;'
    for (const face of faces) {
      const part = yaoPart(formId, face)
      expect(part.contours).toHaveLength(face === 'serif' && formId === 'returning' ? 2 : 1)
      const d0 = svgPath([placed(part, part.box, part.box, 0, '')])
      const rings = pathRings(d0, 12)
      // Every returning 幺 keeps its upper-right returning cap (>) and balanced stroke weight.
      const capMask = fill(rings, 48, [540, 580, 760, 720])
      expect(capMask.reduce((s, v) => s + v, 0) / capMask.length).toBeGreaterThan(0.08)
      const fullMask = fill(rings, 96, part.box)
      const ink = fullMask.reduce((s, v) => s + v, 0) / fullMask.length
      expect(ink).toBeGreaterThan(0.16)
      expect(ink).toBeLessThan(0.30)
      standalone.add(JSON.stringify(part.contours[0].light.slice(0, 8)))
      const d = rateDrawing(`⿳亠⿴{11}${token}十`, face)
      expect(d).toBeTruthy()
      ratePaths.add(d)
    }
    expect(standalone.size).toBe(6)
    expect(ratePaths.size).toBe(6)
  }
})

test('pen-writing returning 幺 uses a Kureedo pen-kai outline in both standalone and 率 hosts', async () => {
  expect(windingOf(pathRings(penDesign.forms.returning.standalone, 12))).toBe(1)
  const penYao = yaoPart('returning', 'pen-writing')
  const serifYao = yaoPart('returning', 'serif')
  expect(penYao).not.toBe(serifYao)
  expect(penYao.contours).toHaveLength(1)
  const w = penYao.box[2] - penYao.box[0]
  const h = penYao.box[3] - penYao.box[1]
  expect(w / h).toBeGreaterThan(0.84)
  expect(w / h).toBeLessThan(0.92)
  // Standalone preview switches only returning to the pen-kai outline, keeping folded/detached and serif unchanged.
  const penDraw = composerPreview({ base: '', separate: true, fontStyle: 'pen-writing' })
  const serifDraw = composerPreview({ base: '', separate: true, fontStyle: 'serif' })
  expect((await penDraw('&VR-5E7A-03;')).d).not.toBe((await serifDraw('&VR-5E7A-03;')).d)
  expect((await penDraw('&VR-5E7A-02;')).d).toBe((await serifDraw('&VR-5E7A-02;')).d)
  expect((await penDraw('幺󠄀')).d).toBe((await serifDraw('幺󠄀')).d)
  // Rate hosts keep distinct folded/detached/returning outlines, preserve Kureedo's native lower half,
  // and only reshape the upper turn with matching ink density.
  const rateRet = rateDrawing('⿳亠⿴{11}&VR-5E7A-03;十', 'pen-writing')
  const rateFold = rateDrawing('⿳亠⿴{11}&VR-5E7A-02;十', 'pen-writing')
  expect(rateRet).toBeTruthy()
  expect(rateRet).not.toBe(rateFold)
  const box = [0, -120, 1000, 880]
  const size = 200
  const retMask = fill(pathRings(/** @type {string} */ (rateRet), 12), size, box)
  const foldMask = fill(pathRings(/** @type {string} */ (rateFold), 12), size, box)
  let upperDiff = 0, lowerInter = 0, lowerUnion = 0, retInk = 0, foldInk = 0
  for (let gy = 0; gy < size; gy++) {
    const y = box[3] - ((gy + 0.5) / size) * (box[3] - box[1])
    for (let gx = 0; gx < size; gx++) {
      const x = box[0] + ((gx + 0.5) / size) * (box[2] - box[0])
      const r = retMask[gy * size + gx], f = foldMask[gy * size + gx]
      retInk += r
      foldInk += f
      if (x >= 330 && x <= 700 && y >= 240 && y <= 410) {
        if (r && f) lowerInter++
        if (r || f) lowerUnion++
      }
      if (x >= 330 && x <= 700 && y > 410 && y <= 660 && r !== f) upperDiff++
    }
  }
  expect(lowerInter / lowerUnion).toBeGreaterThan(0.9)
  expect(upperDiff).toBeGreaterThan(150)
  expect(Math.abs(retInk - foldInk) / foldInk).toBeLessThan(0.03)
})
