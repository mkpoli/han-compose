import { describe, expect, test } from 'bun:test'
import { nestUnderArch } from '../src/arch-nesting.js'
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

describe('rigid arch nesting (arch-nesting.js)', () => {
  test('rigidly tucks a bottom operand into a concave arch without warping any contour', () => {
    // Top arch: roof bar [100..900, 740..820] + left leg [100..220, 480..820] + right leg [780..900, 480..820]
    const roof = rectContour(100, 740, 900, 820)
    const leftLeg = rectContour(100, 480, 220, 820)
    const rightLeg = rectContour(780, 480, 900, 820)
    const origRoof = Float64Array.from(roof.light)
    const topPart = makePlaced([roof, leftLeg, rightLeg], [100, 480, 900, 820], [100, 480, 900, 820], 'glyph 龹')

    // Bottom operand: [180..820, 100..520] — its shoulders clip the legs at full width,
    // but narrowing slightly lets it tuck deep into the [220..780, 480..740] cavity.
    const botC = rectContour(180, 100, 820, 520)
    const origBot = Float64Array.from(botC.light)
    const botPart = makePlaced([botC], [180, 100, 820, 520], [180, 100, 820, 520], 'glyph 刀')

    const changed = nestUnderArch([topPart], [botPart], { least: 16, stem: 80 })
    expect(changed).toBe(true)

    // Zero contour warping: contour arrays are strictly untouched.
    expect(Array.from(topPart.part.contours[0].light)).toEqual(Array.from(origRoof))
    expect(Array.from(botPart.part.contours[0].light)).toEqual(Array.from(origBot))

    // Bottom operand rose significantly into the arch and narrowed modestly to clear the legs.
    expect(botPart.target[3]).toBeGreaterThan(600)
    expect(botPart.target[2] - botPart.target[0]).toBeLessThan(820 - 180)
  })

  test('skips flat-bottomed top operands and same-origin cuts', () => {
    const flatTop = makePlaced([rectContour(100, 520, 900, 850)], [100, 520, 900, 850], [100, 520, 900, 850], 'glyph 日')
    const bot = makePlaced([rectContour(200, 100, 800, 480)], [200, 100, 800, 480], [200, 100, 800, 480], 'glyph 口')
    expect(nestUnderArch([flatTop], [bot], { least: 16, stem: 80 })).toBe(false)

    const archTop = makePlaced(
      [rectContour(100, 740, 900, 820), rectContour(100, 480, 220, 820), rectContour(780, 480, 900, 820)],
      [100, 480, 900, 820], [100, 480, 900, 820], 'learned 券',
    )
    const sameBot = makePlaced([rectContour(180, 100, 820, 520)], [180, 100, 820, 520], [180, 100, 820, 520], 'learned 券')
    expect(nestUnderArch([archTop], [sameBot], { least: 16, stem: 80 })).toBe(false)
  })
})
