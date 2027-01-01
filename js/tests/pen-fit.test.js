import { describe, expect, test } from 'bun:test'
import { drawnBox, placed, union } from '../src/geometry.js'
import {
  centreTops, fillFace, inkGap, isTriple, keepSlope, levelsOf, ownWidths, riseToCover, seatTriple, settleLines, settleSeams,
} from '../src/pen-fit.js'

const contour = (...points) => {
  const light = Float64Array.from(points.flat())
  return { ops: points.map((_, i) => [i ? 'L' : 'M', 1]), light, heavy: light }
}
const bar = (x0, y0, x1, y1, target = [x0, y0, x1, y1]) =>
  placed({ contours: [contour([x0, y0], [x1, y0], [x1, y1], [x0, y1])], box: [x0, y0, x1, y1] }, [x0, y0, x1, y1], target, 0, 'glyph test')
const FACE = [65, -88, 949, 799]

describe('Pen seats', () => {
  test('a triple is one part over a pair of itself', () => {
    expect(isTriple(['⿱', '友', ['⿰', '友', '友']])).toBe(true)
    expect(isTriple(['⿱', ['⿰', '木', '寸'], ['⿰', ['⿰', '木', '寸'], ['⿰', '木', '寸']]])).toBe(true)
    expect(isTriple(['⿱', '友', ['⿰', '友', '又']])).toBe(false)
    expect(isTriple(['⿰', '友', ['⿱', '友', '友']])).toBe(false)
  })

  test('the pair of a triple spans the character and the top is narrower', () => {
    const box = [60, -60, 940, 800]
    const out = [bar(...box, [65, 390, 949, 799]), bar(...box, [200, -80, 490, 230]), bar(...box, [510, -80, 800, 230])]
    expect(seatTriple(['⿱', '友', ['⿰', '友', '友']], out, FACE, FACE, box)).toBe(true)
    const [top, left, right] = out.map(p => p.target), pair = union([left, right])
    expect(pair[2] - pair[0]).toBeGreaterThan(860)
    expect(top[2] - top[0]).toBeLessThan(0.85 * (pair[2] - pair[0]))
    expect((top[0] + top[2]) / 2).toBeCloseTo((pair[0] + pair[2]) / 2, 3)
    expect(left[2]).toBeLessThan(right[0])
  })

  test('a form of one weight in a triple gives way to the cut beside it', () => {
    const box = [60, -60, 940, 800], out = [bar(...box), { ...bar(...box), fixed: true }, { ...bar(...box), fixed: true }]
    seatTriple(['⿱', '天', ['⿰', '天', '天']], out, FACE, FACE, box)
    expect(out.every(p => !p.fixed && p.part === out[0].part)).toBe(true)
  })

  test('a row that touches is parted, a loose one drawn together, the outer edges kept', () => {
    for (const [left, right] of [[480, 484], [400, 480]]) {
      const a = bar(60, 0, left, 700), b = bar(right, 0, 940, 700)
      settleSeams([[0, [a], [b]]], [a, b])
      const gap = inkGap([a], [b])
      expect(gap).toBeGreaterThanOrEqual(12)
      expect(gap).toBeLessThanOrEqual(45)
      expect([a.target[0], b.target[2]]).toEqual([60, 940])
    }
  })

  test('a mirrored part moves the edge that faces its neighbour', () => {
    const a = bar(0, 0, 400, 700), b = { ...bar(500, 0, 900, 700), flips: [{ x: true, y: false, about: [700, 350] }] }
    settleSeams([[0, [a], [b]]], [a, b])
    expect(a.target[0]).toBe(0)
    expect(drawnBox(b)[2]).toBe(900)
    expect(inkGap([a], [b])).toBeLessThanOrEqual(45)
  })

  test('a row mirrored as a whole keeps its outer edges', () => {
    const flips = [{ x: true, y: false, about: [500, 350] }], a = { ...bar(0, 0, 400, 700), flips }, b = { ...bar(500, 0, 900, 700), flips }
    settleSeams([[0, [a], [b]]], [a, b])
    expect(drawnBox(a)[2]).toBe(1000)
    expect(drawnBox(b)[0]).toBe(100)
    expect(inkGap([a], [b])).toBeLessThanOrEqual(45)
    expect(levelsOf(['⿾', ['⿰', '日', '日']], [a, b])).toEqual([])
    // A description drawn as fewer parts than it names has no levels.
    expect(levelsOf(['⿰', '日', '日'], [a])).toEqual([])
  })

  test('a lone upright reaches the stroke over it', () => {
    const lid = bar(100, 400, 900, 700), stem = bar(480, -80, 540, 360)
    settleSeams([[1, [lid], [stem]]], [lid, stem])
    expect(stem.target.map(Math.round)).toEqual([480, -80, 540, 414])
  })

  test('a long foot that reaches past the part beside it is not taken for a mirrored row', () => {
    const foot = bar(100, 0, 1000, 700), held = bar(300, 200, 600, 700)
    expect(levelsOf(['⿰', '见', '日'], [foot, held])).toHaveLength(1)
  })

  test('a lone upright of a stack turned round reaches the stroke under it', () => {
    const flips = [{ x: true, y: true, about: [500, 350] }]
    const lid = { ...bar(100, 400, 900, 700), flips }, stem = { ...bar(480, -80, 540, 360), flips }
    settleSeams([[1, [lid], [stem]]], [lid, stem])
    expect(drawnBox(stem).map(Math.round)).toEqual([460, 286, 520, 780])
  })

  test('a part squeezed below its proportions takes width back inside its stack', () => {
    for (const [tall, wider] of [[600, true], [300, false]]) {
      const lid = bar(100, 640, 900, 800), low = bar(0, 0, 600, 600, [400, 20, 700, 20 + tall])
      ownWidths(levelsOf(['⿱', '罒', '日'], [lid, low]), () => [])
      expect(low.target[2] - low.target[0] > 300).toBe(wider)
      expect(low.target[0]).toBeGreaterThanOrEqual(100)
      expect(low.target[2]).toBeLessThanOrEqual(900)
    }
    // A cut that already fills most of its stack (吕 in ⿳亠吕夂) is not bloated further.
    const top = bar(100, 640, 700, 800), mid = bar(0, 0, 600, 300, [180, 200, 620, 500])
    ownWidths(levelsOf(['⿱', '亠', '吕'], [top, mid]), () => [])
    expect(mid.target[2] - mid.target[0]).toBeCloseTo(440, 5)
  })

  test('a narrowed part keeps the slope of its bars', () => {
    const lines = [0, 300].map(y => contour([0, y], [800, y + 80], [800, y + 130], [0, y + 50]))
    const part = placed({ contours: lines, box: [0, 0, 800, 430] }, [0, 0, 800, 430], [0, 0, 400, 430], 0, 'glyph 罒')
    part.part.strokes = [[1, [0]]]
    keepSlope([part])
    expect(part.part.strokes).toEqual([[1, [0]]])
    const [, y0, , y1] = part.part.contours[0].light
    // 80 across 800 is a slope of .1, and stays .1 at half the width.
    expect((y1 - y0) / 400).toBeCloseTo(0.1, 5)
  })

  test('a part of a mirrored stack takes the mirrored place', () => {
    const flips = [{ x: true, y: false, about: [500, 400] }]
    const top = { ...bar(0, 600, 1000, 800), flips }, low = { ...bar(100, 0, 900, 400), flips }
    ownWidths(levelsOf(['⿱', '罒', '日'], [top, low]), part => part === '日' ? Array(6).fill([0.5, 0.3]) : [])
    expect([drawnBox(low)[0], drawnBox(low)[2]].map(Math.round)).toEqual([450, 950])
  })

  test('a part takes the width its cuts have in that place', () => {
    const top = bar(0, 0, 100, 100, [20, 500, 980, 800]), low = bar(0, 0, 100, 100, [0, 0, 1000, 480])
    ownWidths(levelsOf(['⿱', '吅', '厂'], [top, low]), part => part === '吅' ? Array(6).fill([0.7, 0.5]) : [])
    expect(top.target.map(Math.round)).toEqual([150, 500, 850, 800])
    const left = bar(0, 0, 100, 100, [0, 0, 450, 800]), right = bar(0, 0, 100, 100, [470, 0, 1000, 800])
    ownWidths(levelsOf(['⿰', '彳', '复'], [left, right]), part => part === '彳' ? Array(6).fill([0.4, 0.2]) : [])
    expect([left.target[2], right.target[0]].map(Math.round)).toEqual([400, 420])
  })

  test('a part narrowed between the legs over it stays between them', () => {
    for (const [leg, width] of [[200, 480], [490, 810]]) {
      const square = (x0, y0, x1, y1) => contour([x0, y0], [x1, y0], [x1, y1], [x0, y1])
      const box = [0, leg, 1000, 800], lines = [square(0, 500, 1000, 800), square(0, leg, 200, 500), square(800, leg, 1000, 500)]
      const top = placed({ contours: lines, box }, box, box, 0, 'glyph 其'), foot = bar(0, 0, 100, 100, [260, 0, 740, 440])
      ownWidths(levelsOf(['⿱', '其', '朩'], [top, foot]), part => part === '朩' ? Array(6).fill([0.9, 0.5]) : [])
      expect(foot.target[2] - foot.target[0]).toBeCloseTo(width, 5)
    }
  })

  test('a top stands over the middle of the bar it covers', () => {
    const top = bar(100, 600, 500, 800), beam = bar(200, 540, 900, 580), foot = bar(0, 0, 60, 400)
    centreTops([{ node: ['⿱', '吅', '厂'], axis: 1, groups: [[top], [beam, foot]] }])
    expect(top.target.map(Math.round)).toEqual([350, 600, 750, 800])
  })

  test('each half of a row rises to its cover', () => {
    const lid = bar(0, 700, 900, 800), left = bar(0, 0, 400, 600), right = bar(430, 0, 900, 676)
    riseToCover(levelsOf(['⿱', '冖', ['⿰', '彳', '复']], [lid, left, right]))
    expect([left.target[3], right.target[3]].map(Math.round)).toEqual([672, 676])
    // Under a hollow canopy with hanging legs, a half already tucked inside rises only to its sibling's head.
    const roof = placed({ contours: [contour([0, 700], [900, 700], [900, 800], [0, 800]), contour([0, 540], [40, 540], [40, 700], [0, 700])], box: [0, 540, 900, 800] }, [0, 540, 900, 800], [0, 540, 900, 800], 0, 'glyph 冖')
    const chi = bar(100, 0, 340, 600), stack = bar(400, 0, 900, 614)
    riseToCover(levelsOf(['⿱', '冖', ['⿰', '彳', '复']], [roof, chi, stack]))
    expect([chi.target[3], stack.target[3]].map(Math.round)).toEqual([614, 614])
  })

  test('two stacks side by side share a head and a foot line, and fill the face', () => {
    const out = [bar(80, 400, 450, 760), bar(80, -40, 450, 380), bar(480, 400, 930, 790), bar(480, -80, 930, 380)]
    const tree = ['⿰', ['⿱', '民', '日'], ['⿱', '攴', '山']]
    fillFace(tree, out, FACE)
    settleLines(levelsOf(tree, out))
    const [left, right] = [out.slice(0, 2), out.slice(2)].map(group => union(group.map(p => p.target)))
    expect(right[3]).toBeCloseTo(799, 3)
    expect(right[1]).toBeCloseTo(-88, 3)
    expect(right[3] - left[3]).toBeLessThanOrEqual(15.01)
    expect(left[1] - right[1]).toBeLessThanOrEqual(15.01)
    expect([left[0], right[2]].map(Math.round)).toEqual([65, 949])
  })
})
