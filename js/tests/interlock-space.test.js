import { describe, expect, test } from 'bun:test'
import { isInterlockedVerticalPair, resolveInterlockCollision } from '../src/interlock-space.js'
import { placed } from '../src/geometry.js'

function rectContour(x0, y0, x1, y1) {
  const light = Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1])
  return {
    ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]],
    light,
    heavy: light,
  }
}

function makePlaced(contours, box, target = box, origin = 'glyph test') {
  return placed({ contours, box }, box, target, 100, origin)
}

describe('interlock-preserving vertical spacing (interlock-space.js)', () => {
  test('detects deep learned vertical interlocks and ignores shallow or separated stacks', () => {
    const topArch = makePlaced([rectContour(100, 200, 900, 840)], [100, 200, 900, 840])
    const deepInner = makePlaced([rectContour(250, 0, 750, 340)], [250, 0, 750, 340])
    const shallowInner = makePlaced([rectContour(250, 0, 750, 240)], [250, 0, 750, 240])

    expect(isInterlockedVerticalPair([topArch], [deepInner], { facingY: 20, stem: 80 })).toBe(true)
    expect(isInterlockedVerticalPair([topArch], [shallowInner], { facingY: 20, stem: 80 })).toBe(false)
  })

  test('leaves interlocked pairs untouched when 2D ink overlap is within tolerance', () => {
    const roof = rectContour(100, 680, 900, 760)
    const leftLeg = rectContour(100, 200, 200, 760)
    const rightLeg = rectContour(800, 200, 900, 760)
    const topArch = makePlaced([roof, leftLeg, rightLeg], [100, 200, 900, 760])
    const inner = makePlaced([rectContour(260, 40, 740, 420)], [260, 40, 740, 420])
    const origTarget = inner.target.slice()

    expect(resolveInterlockCollision([topArch], [inner])).toBe(false)
    expect(inner.target).toEqual(origTarget)
  })

  test('resolves a real 2D ink weld by moving only the bottom operand rigidly while keeping top intact', () => {
    const roof = rectContour(100, 360, 900, 440)
    const leftLeg = rectContour(100, 200, 200, 440)
    const rightLeg = rectContour(800, 200, 900, 440)
    const topArch = makePlaced([roof, leftLeg, rightLeg], [100, 200, 900, 440])
    const origTopTarget = topArch.target.slice()

    // Bottom operand overlaps top roof bar by 30 units (well above COLLISION_TOL).
    const inner = makePlaced([rectContour(260, 80, 740, 390)], [260, 80, 740, 390])
    const origInnerCx = (inner.target[0] + inner.target[2]) / 2

    expect(resolveInterlockCollision([topArch], [inner])).toBe(true)
    expect(topArch.target).toEqual(origTopTarget)
    expect(inner.target[3]).toBeLessThan(390)
    expect((inner.target[0] + inner.target[2]) / 2).toBeCloseTo(origInnerCx, 5)
  })
})
