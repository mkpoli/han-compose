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

  test('retracts a localized vertical stem protrusion in vertical stacks (axis 1)', () => {
    // Top operand: horizontal bar [100..900, 620..700] + descending center stem [460..540, 480..700]
    const topBar = rectContour(100, 620, 900, 700, 8)
    const topStem = rectContour(460, 480, 540, 700, 8)
    const origStemLight = Float64Array.from(topStem.light)
    const origStemHeavy = Float64Array.from(topStem.heavy)
    const topPart = makePlaced([topBar, topStem], [100, 480, 900, 700], [100, 480, 900, 700], 'glyph 十')

    // Bottom operand: flat horizontal top edge [100..900, 120..500] (overlaps stem by 20 units)
    const botBox = rectContour(100, 120, 900, 500)
    const botPart = makePlaced([botBox], [100, 120, 900, 500], [100, 120, 900, 500], 'glyph 口')

    const changed = yieldFacingProtrusions([topPart], [botPart], { axis: 1, least: 16, stem: 80 })
    expect(changed).toBe(true)

    // Original arrays are untouched.
    expect(Array.from(topStem.light)).toEqual(Array.from(origStemLight))

    // Descending stem tip lifted clear of bottom operand's top edge (500 + 16 = 516).
    const newStem = topPart.part.contours[1]
    const newStemBottom = Math.min(newStem.light[1], newStem.light[3])
    expect(newStemBottom).toBeGreaterThanOrEqual(515)

    // Heavy-light delta is preserved on retracted y coordinates.
    for (let i = 1; i < newStem.light.length; i += 2) {
      expect(newStem.heavy[i] - newStem.light[i]).toBeCloseTo(origStemHeavy[i] - origStemLight[i], 5)
    }

    // Flat bottom operand did not protrude and stays untouched.
    expect(botPart.part.contours[0].light[5]).toBeCloseTo(500, 5)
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
