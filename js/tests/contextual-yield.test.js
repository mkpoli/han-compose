import { describe, expect, test } from 'bun:test'
import { yieldFacingProtrusions } from '../src/contextual-yield.js'
import { placed } from '../src/geometry.js'

function rectContour(x0, y0, x1, y1, heavyPad = 0) {
  const light = Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1])
  const heavy = heavyPad === 0 ? light : Float64Array.from([
    x0 - heavyPad, y0 - heavyPad,
    x1 + heavyPad, y0 - heavyPad,
    x1 + heavyPad, y1 + heavyPad,
    x0 - heavyPad, y1 + heavyPad,
  ])
  return {
    ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]],
    light,
    heavy,
  }
}

function makePlaced(contours, box, target = box, origin = 'glyph test', extra = {}) {
  return { ...placed({ contours, box }, box, target, 100, origin), ...extra }
}

describe('contextual yielding (避讓)', () => {
  test('retracts a localized right-protruding bar on the left operand while leaving flat right operand and stem intact', () => {
    // Left operand: vertical stem [120..200, 100..900] + bottom horizontal bar [100..520, 100..180]
    const stemC = rectContour(120, 100, 200, 900, 10)
    const barC = rectContour(100, 100, 520, 180, 10)
    const origBarLight = Float64Array.from(barC.light)
    const origBarHeavy = Float64Array.from(barC.heavy)
    const aPart = makePlaced([stemC, barC], [100, 100, 520, 900], [100, 100, 520, 900], 'glyph 土')

    // Right operand: flat vertical wall [500..850, 100..900] (overlaps bar by 20 units)
    const bWall = rectContour(500, 100, 850, 900)
    const bPart = makePlaced([bWall], [500, 100, 850, 900], [500, 100, 850, 900], 'glyph 口')

    const changed = yieldFacingProtrusions([aPart], [bPart], { least: 16, stem: 80 })
    expect(changed).toBe(true)

    // Original contour arrays were not mutated.
    expect(Array.from(barC.light)).toEqual(Array.from(origBarLight))
    expect(Array.from(barC.heavy)).toEqual(Array.from(origBarHeavy))

    // The protruding right edge of the bottom bar pulled back clear of b's left wall (500 - 16 = 484).
    const newBar = aPart.part.contours[1]
    const newBarRight = Math.max(newBar.light[2], newBar.light[4])
    expect(newBarRight).toBeLessThanOrEqual(485)
    expect(newBarRight).toBeGreaterThan(430)

    // Heavy-light delta is preserved on the retracted bar points.
    for (let i = 0; i < newBar.light.length; i += 2) {
      expect(newBar.heavy[i] - newBar.light[i]).toBeCloseTo(origBarHeavy[i] - origBarLight[i], 5)
    }

    // The left operand's vertical stem (x in [120..200], left of influence zone) is untouched.
    const newStem = aPart.part.contours[0]
    expect(newStem.light[0]).toBeCloseTo(120, 5)
    expect(newStem.light[2]).toBeCloseTo(200, 5)

    // The flat right operand did not protrude and stays untouched.
    expect(bPart.part.contours[0].light[0]).toBeCloseTo(500, 5)
  })

  test('shortens a bar whole, its serif in its own shape', () => {
    const bar = { ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1], ['L', 1]], light: Float64Array.from([100, 300, 460, 300, 520, 320, 470, 380, 440, 330]) }
    bar.heavy = bar.light
    const stem = rectContour(120, 100, 200, 900)
    const a = makePlaced([stem, bar], [100, 100, 520, 900])
    const b = makePlaced([rectContour(500, 100, 850, 900)], [500, 100, 850, 900])
    expect(yieldFacingProtrusions([a], [b], { least: 16, stem: 80 })).toBe(true)
    const [, moved] = a.part.contours, shift = [2, 4, 6, 8].map(i => moved.light[i] - bar.light[i])
    expect(shift[0]).toBeLessThan(-20)
    for (const s of shift) expect(s).toBeCloseTo(shift[0], 5)
  })

  test('leaves a bar that ends far from the neighbour alone', () => {
    const wing = rectContour(100, 300, 280, 340), reaching = rectContour(300, 300, 560, 340)
    const a = makePlaced([rectContour(300, 100, 380, 900), wing, reaching], [100, 100, 560, 900])
    const b = makePlaced([rectContour(540, 100, 850, 900)], [540, 100, 850, 900])
    expect(yieldFacingProtrusions([a], [b], { least: 16, stem: 80 })).toBe(true)
    expect(Array.from(a.part.contours[1].light)).toEqual(Array.from(wing.light))
    expect(a.part.contours[2].light[2]).toBeLessThan(530)
  })

  test('shortens a bar without folding its shaft over its end', () => {
    const bar = { ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1], ['L', 1], ['L', 1]], light: Float64Array.from([100, 300, 405, 300, 415, 300, 520, 300, 520, 360, 100, 360]) }
    bar.heavy = bar.light
    const a = makePlaced([rectContour(120, 100, 200, 900), bar], [100, 100, 520, 900])
    const b = makePlaced([rectContour(490, 100, 850, 900)], [490, 100, 850, 900])
    expect(yieldFacingProtrusions([a], [b], { least: 16, stem: 80 })).toBe(true)
    const xs = [0, 2, 4, 6].map(i => a.part.contours[1].light[i])
    for (let i = 1; i < xs.length; i++) expect(xs[i]).toBeGreaterThanOrEqual(xs[i - 1])
  })

  test('leaves a rigid entry stroke its shape and its neighbour alone', () => {
    const wall = makePlaced([rectContour(100, 100, 420, 900)], [100, 100, 420, 900], [100, 100, 420, 900], 'glyph 口')
    const hooked = makePlaced([rectContour(560, 100, 880, 900), rectContour(400, 600, 620, 690)], [400, 100, 880, 900], [400, 100, 880, 900], 'learned 叹')
    hooked.part.rigid = true
    const before = [wall, hooked].map(p => p.part.contours)
    expect(yieldFacingProtrusions([wall], [hooked], { least: 16, stem: 80 })).toBe(false)
    expect([wall, hooked].map(p => p.part.contours)).toEqual(before)
  })

  test('retracts a localized left-protruding foot on the right operand while leaving flat left operand intact', () => {
    // Left operand: flat vertical wall [100..420, 100..900] (like 日)
    const aPart = makePlaced([rectContour(100, 100, 420, 900)], [100, 100, 420, 900], [100, 100, 420, 900], 'glyph 日')

    // Right operand: body [560..880, 100..900] + lower-left foot [400..620, 100..190] (overlaps by 20)
    const bodyC = rectContour(560, 100, 880, 900)
    const footC = rectContour(400, 100, 620, 190)
    const bPart = makePlaced([bodyC, footC], [400, 100, 880, 900], [400, 100, 880, 900], 'glyph 見')

    const changed = yieldFacingProtrusions([aPart], [bPart], { least: 16, stem: 80 })
    expect(changed).toBe(true)

    // Left wall of the protruding foot moved rightward clear of a's right wall (420 + 16 = 436).
    const newFoot = bPart.part.contours[1]
    const newFootLeft = Math.min(newFoot.light[0], newFoot.light[6])
    expect(newFootLeft).toBeGreaterThanOrEqual(435)

    // Flat left operand stays untouched.
    expect(aPart.part.contours[0].light[2]).toBeCloseTo(420, 5)
  })

  test('skips full-height parallel collisions and same-origin designed cuts', () => {
    // Two tall rectangles overlapping across their full height -> not a localized protrusion.
    const aTall = makePlaced([rectContour(100, 100, 510, 900)], [100, 100, 510, 900], [100, 100, 510, 900], 'glyph A')
    const bTall = makePlaced([rectContour(490, 100, 880, 900)], [490, 100, 880, 900], [490, 100, 880, 900], 'glyph B')
    expect(yieldFacingProtrusions([aTall], [bTall], { least: 16, stem: 80 })).toBe(false)

    // Two cuts from the same native host glyph -> skip.
    const aSame = makePlaced([rectContour(120, 100, 200, 900), rectContour(100, 100, 520, 180)], [100, 100, 520, 900], [100, 100, 520, 900], 'learned 嫌')
    const bSame = makePlaced([rectContour(500, 100, 850, 900)], [500, 100, 850, 900], [500, 100, 850, 900], 'learned 嫌')
    expect(yieldFacingProtrusions([aSame], [bSame], { least: 16, stem: 80 })).toBe(false)
  })
})
