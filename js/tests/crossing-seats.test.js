import { describe, expect, it } from 'bun:test'
import { crossingFrame, crossingSeat, seatedContours, throughKnots } from '../src/crossing-seats.js'
import { EM_BOX, pointsBox } from '../src/geometry.js'

/** A closed rectangle, wound as an outline. */
const bar = (x0, y0, x1, y1) => {
  const light = Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0])
  return { ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]], light, heavy: light, width: null }
}

describe('the places of the parts of a crossing', () => {
  it('finds a crossing written either way round', () => {
    expect(crossingSeat('木', '䀠')?.p.map(([ch]) => ch)).toEqual(['木', '目', '目'])
    expect(crossingSeat('䀠', '木')).toBe(crossingSeat('木', '䀠'))
    expect(crossingSeat('木', '𥈸')).toBeNull()
  })

  it('passes through every knot and never turns back', () => {
    const xs = [0.1, 0.3, 0.5, 0.9], ys = [0.1, 0.15, 0.6, 0.9]
    xs.forEach((x, i) => expect(throughKnots(x, xs, ys)).toBeCloseTo(ys[i], 9))
    let last = -Infinity
    for (let z = 0; z <= 1; z += 0.01) {
      const at = throughKnots(z, xs, ys)
      expect(at).toBeGreaterThanOrEqual(last)
      last = at
    }
  })

  it('carries a bar to its height with its thickness kept', () => {
    // Two bars and the space between them; the lower one moves up to the middle of the square.
    const contours = [bar(0, 740, 1000, 800), bar(0, 440, 1000, 500), bar(0, 0, 1000, 60)]
    const glyph = { contours, box: [0, 0, 1000, 800] }
    const frame = crossingFrame({ f: [0, 0, 1, 1], p: [] }, [0, 0, 800, 800])
    const moved = seatedContours(glyph, frame, ['三', [[0, 1], [0, 1]], [[0, 0.4, 1], [0, 0.2, 1]]])
    const boxes = moved.map(c => pointsBox(c.light)), tall = boxes.map(b => b[3] - b[1])
    expect((boxes[1][1] + boxes[1][3]) / 2).toBeGreaterThan(600)
    expect(Math.max(...tall) - Math.min(...tall)).toBeLessThan(1)
  })

  it('keeps the margins of a crossing alone in the square', () => {
    const seat = crossingSeat('卩', '丶'), frame = crossingFrame(seat, EM_BOX)
    expect(frame.x(seat.f[0])).toBeGreaterThan(EM_BOX[0])
    expect(frame.x(seat.f[2])).toBeLessThan(EM_BOX[2])
  })
})
