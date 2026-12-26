// The foot of a glyph is drawn out under a part only where it rises by a stem at its left, and a part
// inside a larger character is framed as the face frames it at full size.
import { expect, test } from 'bun:test'
import { Composer, formsRow, sweptPart } from '../src/compose.js'
import { placed } from '../src/geometry.js'
import { constants } from './fixtures/small-export.js'

const outline = points => ({ ops: [['M', 1], ...Array(points.length / 2 - 1).fill(['L', 1]), ['Z', 0]],
  light: Float64Array.from(points), heavy: Float64Array.from(points), width: [80, 40] })
const box = (x0, y0, x1, y1) => outline([x0, y0, x1, y0, x1, y1, x0, y1])
const glyph = contours => {
  const xs = contours.flatMap(c => [...c.light].filter((_, i) => !(i % 2))), ys = contours.flatMap(c => [...c.light].filter((_, i) => i % 2))
  const part = { contours, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
  return placed(part, part.box, part.box.slice(), 1000, 'glyph X')
}
const spanOf = c => { const xs = [...c.light].filter((_, i) => !(i % 2)); return [Math.min(...xs), Math.max(...xs)] }

test('a stroke that rises at its right alone is no foot', () => {
  // 乃: the hook at the foot of its right side points left.
  const hook = outline([350, 0, 1000, 0, 1000, 600, 920, 600, 920, 60, 350, 60])
  const body = box(0, 0, 80, 1000), top = box(0, 920, 800, 1000)
  expect(sweptPart(glyph([body, top, hook]), 450, constants)).toBeNull()
})

test('a stem drawn as a stroke of its own keeps its width over the foot', () => {
  // 巴 in Noto Serif: the stem overlaps the turn of the foot.
  const foot = outline([0, 0, 1000, 0, 1000, 320, 950, 320, 950, 60, 80, 60, 80, 200, 0, 200])
  const stem = box(0, 100, 80, 1000), top = box(40, 920, 800, 1000), side = box(720, 400, 800, 1000)
  const swept = sweptPart(glyph([stem, top, side, foot]), 450, constants)
  expect(swept?.map(p => p.part.contours.length)).toEqual([2, 2])
  const spans = (swept ?? [])[1].part.contours.map(spanOf)
  expect(spans.some(([x0, x1]) => x0 === 0 && x1 === 80)).toBe(true)
})

test('an outer part lacks a foot where its whole glyph is all there is to draw', () => {
  const composer = (parts, swept) => ({ partial: false, enclosing: () => parts, sweptUnder: () => swept })
  const lacks = (parts, swept, outer = '麥') => Composer.prototype.lacksFoot.call(composer(parts, swept), [outer, '青'], [0, 0, 1000, 1000])
  expect(lacks([{ origin: 'glyph 麥' }], null)).toBe(true)
  expect(lacks([{ origin: 'glyph 麥' }], { swept: [], held: [] })).toBe(false)
  expect(lacks([{ origin: 'kin 麪' }], null)).toBe(false)
  expect(lacks([{ origin: 'glyph 麥' }], null, ['⿱', '來', '夂'])).toBe(false)
  // A single stroke holds the part as it is written.
  expect(lacks([{ origin: 'glyph 𠃊' }], null, '𠃊')).toBe(false)
})

test('a stroke whose right end stands high over the foot is an arm', () => {
  // 豸: the stroke falls to a hook at the foot, and an arm of it reaches the right edge above.
  const body = outline([0, 0, 600, 0, 600, 640, 1000, 640, 1000, 720, 0, 720])
  expect(sweptPart(glyph([body, box(100, 760, 900, 1000)]), 450, constants)).toBeNull()
})

test('an outline that ends without a hook closes round no other part', () => {
  const inside = [box(100, 500, 300, 700), box(400, 500, 500, 700)]
  const flat = outline([0, 0, 1000, 0, 1000, 60, 600, 60, 600, 1000, 0, 1000])
  const hooked = outline([0, 0, 1000, 0, 1000, 300, 940, 300, 940, 60, 600, 60, 600, 1000, 0, 1000])
  expect(sweptPart(glyph([flat, ...inside]), 450, constants)).toBeNull()
  expect(sweptPart(glyph([hooked, ...inside]), 450, constants)?.[0].origin).toBe('enclosure glyph X')
})

test('a foot with nothing over it but its own stem has no strokes to press', () => {
  const foot = outline([0, 0, 1000, 0, 1000, 320, 950, 320, 950, 60, 80, 60, 80, 200, 0, 200])
  expect(sweptPart(glyph([box(0, 100, 300, 1000), foot]), 260, { ...constants, STEM_SPAN: 300 })).toBeNull()
})

test('a whole glyph stands beside the part it holds only where the two form a row', () => {
  const at = (...targets) => targets.map(target => ({ origin: 'glyph X', target }))
  expect(formsRow(at([49, 32, 447, 727], [483, -120, 948, 879]))).toBe(true)
  expect(formsRow(at([49, 32, 948, 879], [483, 100, 700, 500]))).toBe(false)
  expect(formsRow(at([49, 32, 447, 727]))).toBe(false)
})

test('a contour of two points does not stop a foot from being read', () => {
  const foot = outline([0, 0, 1000, 0, 1000, 320, 950, 320, 950, 60, 80, 60, 80, 200, 0, 200])
  expect(() => sweptPart(glyph([outline([100, 500, 200, 500]), foot]), 260, constants)).not.toThrow()
})
