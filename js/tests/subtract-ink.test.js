// A stroke taken out of ink drawn as one outline ends at the edge of the stroke it touches, and a
// part of several strokes drawn apart from the rest goes as whole contours.
import { describe, expect, it } from 'bun:test'
import { carve, inkStrokes, joined, likeContours } from '../src/subtract.js'

const STEM = 60
const ring = points => ({ ops: [['M', 1, false], ...points.slice(1).map(() => ['L', 1, false])], light: Float64Array.from(points.flat()), heavy: Float64Array.from(points.flat()), width: null })
const box = (x0, y0, x1, y1) => ring([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
const partOf = contours => {
  const xs = contours.flatMap(c => [...c.light].filter((_, i) => i % 2 === 0)), ys = contours.flatMap(c => [...c.light].filter((_, i) => i % 2))
  return { contours, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] }
}
const without = (part, stroke) => partOf(carve(part, joined(inkStrokes(part, [stroke], STEM).map(f => f.gone)), STEM * 0.4).contours)

describe('a stroke taken out of joined ink', () => {
  // A bar on two legs, with a dot standing on it.
  const over = dot => partOf([ring([[100, 700], [250, 700], [250, 100], [310, 100], [310, 700], [690, 700], [690, 100], [750, 100], [750, 700],
    [900, 700], [900, 760], ...dot, [100, 760]])])

  it('leaves no stub of a dot on the bar, upright, slanting or a wedge', () => {
    const dots = { upright: [[530, 760], [530, 880], [470, 880], [470, 760]], slanting: [[560, 760], [480, 900], [410, 900], [500, 760]],
      wedge: [[530, 760], [580, 890], [430, 910], [470, 760]] }
    for (const dot of Object.values(dots)) {
      const left = without(over(dot), '丶')
      expect(left.contours).toHaveLength(1)
      expect(Math.abs(left.box[3] - 760)).toBeLessThan(12)
      expect([left.box[0], left.box[1], left.box[2]]).toEqual([100, 100, 900])
    }
  })

  it('leaves the uprights over a bar without its remnants', () => {
    // Four uprights under a bar, standing on another that reaches further.
    const legs = [200, 380, 560, 740], up = legs.toReversed().flatMap(x => [[x + 60, 260], [x + 60, 600], [x, 600], [x, 260]])
    const left = without(partOf([ring([[60, 200], [940, 200], [940, 260], ...up, [60, 260]]), box(100, 600, 900, 660)]), '一')
    for (const x of legs) {
      const foot = left.contours.flatMap(c => [...c.light].flatMap((v, i) => i % 2 === 0 && v > x - 40 && v < x + 100 && c.light[i + 1] < 400 ? [[v, c.light[i + 1]]] : []))
      expect(foot.length).toBeGreaterThan(0)
      for (const [px, py] of foot) { expect(px).toBeGreaterThan(x - 12); expect(px).toBeLessThan(x + 72); expect(py).toBeGreaterThan(185) }
    }
  })
})

describe('contours drawn as a part is', () => {
  const frame = [box(0, 0, 60, 900), box(840, 0, 900, 900), box(60, 0, 840, 60)]
  const part = partOf([box(0, 700, 500, 760), box(220, 0, 280, 660), box(0, 300, 180, 360), box(320, 300, 500, 360)])
  const inner = part.contours.map(c => ring(Array.from({ length: 4 }, (_, i) => [c.light[2 * i] * 0.8 + 250, c.light[2 * i + 1] * 0.8 + 180])))

  it('finds them inside a frame', () => {
    expect(likeContours(partOf([...frame, ...inner]), part)?.toSorted((a, b) => a - b)).toEqual([3, 4, 5, 6])
  })

  it('leaves what an enclosure holds', () => {
    const wall = [box(0, 0, 60, 900), box(840, 0, 900, 900), box(60, 0, 840, 60), box(60, 840, 840, 900)], held = box(300, 300, 600, 600), beside = box(-300, 0, -200, 900)
    expect(likeContours(partOf([beside, ...wall, held]), partOf(wall))?.toSorted((a, b) => a - b)).toEqual([1, 2, 3, 4])
  })

  it('is soon done with a glyph of many contours', () => {
    const many = Array.from({ length: 12 }, (_, i) => box(i % 4 * 250, (i >> 2) * 250, i % 4 * 250 + 200, (i >> 2) * 250 + 60 + i * 9))
    const began = performance.now()
    likeContours(partOf(many), partOf([box(0, 0, 900, 60), box(0, 840, 900, 900), box(400, 60, 460, 840)]))
    expect(performance.now() - began).toBeLessThan(1500)
  })

  it('finds none where the glyph has no such part', () => {
    expect(likeContours(partOf([...frame, box(300, 300, 600, 600)]), part)).toBeNull()
  })
})
