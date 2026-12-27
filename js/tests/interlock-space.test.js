import { describe, expect, test } from 'bun:test'
import { componentParts, firstStrokeTrims, tianCut } from '../src/component-forms.js'
import { Composer } from '../src/compose.js'
import { inkOverlap, isInterlockedVerticalPair, resolveInterlockCollision, trimFirstStroke } from '../src/interlock-space.js'
import { EM_BOX, fill, groupRings, placed } from '../src/geometry.js'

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
  test('detects deep arch-pocket interlocks and rejects shallow stacks or non-arch solid blocks', () => {
    const roof = rectContour(100, 680, 900, 840)
    const leftLeg = rectContour(100, 200, 200, 760)
    const rightLeg = rectContour(800, 200, 900, 760)
    const topArch = makePlaced([roof, leftLeg, rightLeg], [100, 200, 900, 840])
    const solidTop = makePlaced([rectContour(100, 200, 900, 840)], [100, 200, 900, 840])
    const deepInner = makePlaced([rectContour(250, 0, 750, 340)], [250, 0, 750, 340])
    const shallowInner = makePlaced([rectContour(250, 0, 750, 240)], [250, 0, 750, 240])

    expect(isInterlockedVerticalPair([topArch], [deepInner], { facingY: 20, stem: 80 })).toBe(true)
    expect(isInterlockedVerticalPair([topArch], [shallowInner], { facingY: 20, stem: 80 })).toBe(false)
    expect(isInterlockedVerticalPair([solidTop], [deepInner], { facingY: 20, stem: 80 })).toBe(false)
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

  test('shrinks a T/丁-style topmost horizontal bar to fit between flanking arch legs without moving lower strokes', () => {
    // Arch with left leg [120..220, 200..700] and right leg [780..880, 200..700] (opening [220..780])
    const leftLeg = rectContour(120, 200, 220, 700)
    const rightLeg = rectContour(780, 200, 880, 700)
    const roof = rectContour(120, 620, 880, 700)
    const topArch = makePlaced([roof, leftLeg, rightLeg], [120, 200, 880, 700])

    // T-shaped lower operand: wide top bar [160..840, 380..440] colliding with legs + vertical stem [460..540, 60..440]
    const topBar = rectContour(160, 380, 840, 440)
    const stemC = rectContour(460, 60, 540, 440)
    const origBarLight = Float64Array.from(topBar.light)
    const lowerT = makePlaced([topBar, stemC], [160, 60, 840, 440])

    expect(resolveInterlockCollision([topArch], [lowerT], { stem: 80 })).toBe(true)

    // Original cached contour array is untouched.
    expect(Array.from(topBar.light)).toEqual(Array.from(origBarLight))

    // Top bar shrunk cleanly inside the [220..780] arch opening, while the lower stem and vertical position stayed intact.
    const newBar = lowerT.part.contours[0]
    expect(Math.min(newBar.light[0], newBar.light[6])).toBeGreaterThanOrEqual(225)
    expect(Math.max(newBar.light[2], newBar.light[4])).toBeLessThanOrEqual(775)
    expect(lowerT.target[3]).toBeCloseTo(440, 5)
  })

  test('shrinks the top bar of a welded single-contour glyph (like serif 豕 in 豢) without moving its lower body', () => {
    const leftLeg = rectContour(120, 200, 220, 700)
    const rightLeg = rectContour(780, 200, 880, 700)
    const roof = rectContour(120, 620, 880, 700)
    const topArch = makePlaced([roof, leftLeg, rightLeg], [120, 200, 880, 700])

    // Single welded T-polygon: top bar [150..850, 380..440] welded to lower body [440..560, 60..380]
    const weldedPts = Float64Array.from([
      150, 440, 850, 440, 850, 380, 560, 380,
      560, 60, 440, 60, 440, 380, 150, 380,
    ])
    const welded = {
      ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1], ['L', 1], ['L', 1], ['L', 1], ['L', 1]],
      light: weldedPts,
      heavy: weldedPts,
    }
    const lowerWelded = makePlaced([welded], [150, 60, 850, 440])

    expect(resolveInterlockCollision([topArch], [lowerWelded], { stem: 80 })).toBe(true)
    const out = lowerWelded.part.contours[0].light
    // Top bar ends retracted inside [220..780]
    expect(out[0]).toBeGreaterThanOrEqual(225)
    expect(out[2]).toBeLessThanOrEqual(775)
    // Lower stem base [440..560, y=60] stayed untouched
    expect(out[8]).toBeCloseTo(560, 5)
    expect(out[10]).toBeCloseTo(440, 5)
  })

  test('keeps the serif, a neighbouring stroke tip and a standing dot rigid when a welded bar shortens', () => {
    const topArch = makePlaced([
      rectContour(120, 620, 880, 700), rectContour(120, 200, 220, 700), rectContour(780, 200, 880, 700),
    ], [120, 200, 880, 700])
    // Bar [150..850, 400..440] with a triangular serif, a dot over its neck, and a branch on the right
    // whose tip ends 30 units under the bar.
    const pts = Float64Array.from([
      150, 440, 470, 440, 450, 500, 500, 510, 530, 440, 740, 440, 800, 490, 850, 440, 850, 400,
      560, 400, 560, 250, 700, 370, 760, 350, 560, 180, 560, 60, 440, 60, 440, 400, 150, 400,
    ])
    const welded = { ops: Array.from({ length: 18 }, (_, i) => [i ? 'L' : 'M', 1]), light: pts, heavy: pts }
    const lower = makePlaced([welded], [150, 60, 850, 510])

    expect(resolveInterlockCollision([topArch], [lower], { stem: 80 })).toBe(true)
    const out = lower.part.contours[0].light
    const moved = Array.from(out, (v, i) => v - pts[i])
    const dx = (/** @type {number} */ i) => moved[2 * i]
    expect(dx(0)).toBeGreaterThan(50)
    expect(dx(17)).toBeCloseTo(dx(0), 5)
    expect(dx(6)).toBeLessThan(-50)
    for (const i of [5, 7, 8]) expect(dx(i)).toBeCloseTo(dx(6), 5)
    for (const i of [1, 2, 3, 4, 9, 10, 11, 12, 13, 14, 15, 16]) expect(dx(i)).toBeCloseTo(0, 5)
  })

  test('shortens a free lower bar that reaches an arch foot, keeping it centred and longest', () => {
    const topArch = makePlaced([
      rectContour(120, 620, 880, 700), rectContour(120, 300, 220, 700), rectContour(780, 300, 880, 700),
    ], [120, 300, 880, 700])
    // 言 without its box: a short bar, the long bar reaching both legs, and a shorter one under it.
    const lower = makePlaced([
      rectContour(300, 440, 700, 480), rectContour(130, 340, 870, 380), rectContour(260, 60, 740, 100),
    ], [130, 60, 870, 480])

    expect(resolveInterlockCollision([topArch], [lower], { stem: 80 })).toBe(true)
    const xs = lower.part.contours.map((/** @type {any} */ c) => {
      const x = Array.from(c.light).filter((_, i) => i % 2 === 0)
      return [Math.min(...x), Math.max(...x)]
    })
    expect(xs[1][0]).toBeGreaterThan(220)
    expect(xs[1][1]).toBeLessThan(780)
    expect(xs[1][0] + xs[1][1]).toBeCloseTo(1000, 5)
    expect(xs[1][1] - xs[1][0]).toBeGreaterThan(1.05 * 480)
    expect(xs[2]).toEqual([260, 740])
  })

  test('keeps the triangular serif of a shortened separate bar rigid', () => {
    const topArch = makePlaced([
      rectContour(120, 620, 880, 700), rectContour(120, 200, 220, 700), rectContour(780, 200, 880, 700),
    ], [120, 200, 880, 700])
    const pts = Float64Array.from([150, 420, 700, 420, 760, 480, 850, 420, 840, 400, 150, 400])
    const bar = { ops: Array.from({ length: 6 }, (_, i) => [i ? 'L' : 'M', 1]), light: pts, heavy: pts }
    const lower = makePlaced([bar, rectContour(460, 60, 540, 400)], [150, 60, 850, 480])

    expect(resolveInterlockCollision([topArch], [lower], { stem: 80 })).toBe(true)
    const out = lower.part.contours[0].light
    const dx = [0, 1, 2, 3, 4, 5].map(i => out[2 * i] - pts[2 * i])
    expect(dx[1]).toBeLessThan(-8)
    for (const i of [2, 3, 4]) expect(dx[i]).toBeCloseTo(dx[1], 5)
    expect(dx[5]).toBeCloseTo(dx[0], 5)
  })

  test('clears a part of settled weight and leaves a flipped part to ordinary spacing', () => {
    const topArch = makePlaced([
      rectContour(120, 620, 880, 700), rectContour(120, 200, 220, 700), rectContour(780, 200, 880, 700),
    ], [120, 200, 880, 700])
    const lower = () => makePlaced([rectContour(150, 400, 850, 440), rectContour(460, 60, 540, 400)], [150, 60, 850, 440])
    const settled = { ...lower(), fixed: true }
    expect(isInterlockedVerticalPair([topArch], [settled])).toBe(true)
    expect(resolveInterlockCollision([topArch], [settled], { stem: 80 })).toBe(true)
    expect(settled.part.contours[0].light[0]).toBeGreaterThan(220)
    expect(isInterlockedVerticalPair([topArch], [{ ...lower(), flips: ['x'] }])).toBe(false)
  })

  describe('joints and weights of a shortened bar', () => {
    const arch = () => [makePlaced([
      rectContour(120, 620, 880, 700), rectContour(120, 200, 220, 700), rectContour(780, 200, 880, 700),
    ], [120, 200, 880, 700])]
    const outline = (/** @type {number[]} */ light, heavy = light) => ({
      ops: Array.from({ length: light.length / 2 }, (_, i) => [i ? 'L' : 'M', 1]),
      light: Float64Array.from(light), heavy: Float64Array.from(heavy),
    })

    test('keeps the floor of a frame on its uprights', () => {
      const bars = [rectContour(160, 380, 840, 440), rectContour(160, 220, 840, 260),
        rectContour(160, 220, 220, 440), rectContour(780, 220, 840, 440)]
      const frame = makePlaced(bars, [160, 220, 840, 440])
      resolveInterlockCollision(arch(), [frame], { stem: 80 })
      frame.part.contours.forEach((/** @type {any} */ c, /** @type {number} */ i) => expect(Array.from(c.light)).toEqual(Array.from(bars[i].light)))
    })

    test('keeps a lintel on uprights that are separate parts', () => {
      const boxes = [[160, 380, 840, 440], [160, 60, 220, 440], [780, 60, 840, 440]]
      const parts = boxes.map(b => ({ ...makePlaced([rectContour(...b)], b), fixed: true }))
      resolveInterlockCollision(arch(), parts, { stem: 80 })
      expect(Array.from(parts[0].part.contours[0].light)).toEqual(Array.from(rectContour(160, 380, 840, 440).light))
      expect(parts[0].target[0]).toBeCloseTo(parts[1].target[0], 5)
      expect(parts[0].target[2]).toBeCloseTo(parts[2].target[2], 5)
    })

    test('keeps the ends of a weighted welded bar upright', () => {
      const light = [150, 440, 850, 440, 850, 380, 560, 380, 560, 60, 440, 60, 440, 380, 150, 380]
      const heavy = light.map((v, i) => (i % 2 && v > 60 ? v + 30 : v))
      const p = { ...makePlaced([outline(light, heavy)], [150, 60, 850, 440]), weight: [1, 1], fixed: true }
      resolveInterlockCollision(arch(), [p], { stem: 80 })
      const out = p.part.contours[0].light
      expect(out[0]).toBeGreaterThan(200)
      expect(out[14]).toBeCloseTo(out[0], 5)
      expect(out[4]).toBeCloseTo(out[2], 5)
    })

    test('refits a pair only when its final weight brings the strokes together', () => {
      const light = [150, 400, 850, 400, 850, 440, 150, 440], heavy = [90, 380, 910, 380, 910, 460, 90, 460]
      const top = arch(), lower = makePlaced([outline(light, heavy), rectContour(480, 60, 520, 400)], [150, 60, 850, 440])
      resolveInterlockCollision(top, [lower], { stem: 80 })
      const overlap = inkOverlap(top, [lower])
      const clear = () => Composer.prototype.clearInterlocks.call(
        /** @type {any} */ ({ interlocked: [[top, [lower], overlap]], hooked: [], stem0: [[80]] }), [...top, lower])
      lower.weight = [0.05, 0.05]
      const before = lower.target.slice(), points = Array.from(lower.part.contours[0].light)
      clear()
      expect(lower.target).toEqual(before)
      expect(Array.from(lower.part.contours[0].light)).toEqual(points)
      lower.weight = [1, 1]
      const welded = inkOverlap(top, [lower])
      expect(welded).toBeGreaterThan(overlap + 0.005)
      clear()
      expect(inkOverlap(top, [lower])).toBeLessThan(welded)
    })

    test('leaves a wide body under a welded bar at its width', () => {
      const p = makePlaced([outline([150, 440, 850, 440, 850, 380, 700, 380, 700, 60, 300, 60, 300, 380, 150, 380])], [150, 60, 850, 440])
      resolveInterlockCollision(arch(), [p], { stem: 80 })
      const out = p.part.contours[0].light
      expect(out[0]).toBeGreaterThan(200)
      for (const [i, x] of [[3, 700], [4, 700], [5, 300], [6, 300]]) expect(out[2 * i]).toBeCloseTo(x, 5)
    })
  })

  test('never shrinks only the top bar when both ends form right-angle corners (直角, e.g. 臼, 㔾, 日)', () => {
    const leftLeg = rectContour(120, 200, 220, 700)
    const rightLeg = rectContour(780, 200, 880, 700)
    const roof = rectContour(120, 620, 880, 700)
    const topArch = makePlaced([roof, leftLeg, rightLeg], [120, 200, 880, 700])

    // Frame with top bar [160..840, 380..440] + left vertical [160..220, 60..440] + right vertical [780..840, 60..440]
    const topBar = rectContour(160, 380, 840, 440)
    const leftWall = rectContour(160, 60, 220, 440)
    const rightWall = rectContour(780, 60, 840, 440)
    const origBarLight = Float64Array.from(topBar.light)
    const boxFrame = makePlaced([topBar, leftWall, rightWall], [160, 60, 840, 440])

    resolveInterlockCollision([topArch], [boxFrame], { stem: 80 })
    // The top bar contour itself must NOT be shrunk independently of the side walls.
    expect(Array.from(boxFrame.part.contours[0].light)).toEqual(Array.from(origBarLight))
  })

  test('detects thin-stroke near-touches via dilated clearance and narrows a cornered frame as a whole', () => {
    const leftLeg = rectContour(120, 200, 220, 700)
    const rightLeg = rectContour(780, 200, 880, 700)
    const roof = rectContour(120, 620, 880, 700)
    const topArch = makePlaced([roof, leftLeg, rightLeg], [120, 200, 880, 700])

    // Cornered frame whose outer walls graze [222..778] (2 units from legs: zero raw overlap, fails dilated clearance).
    const topBar = rectContour(222, 380, 778, 420)
    const leftWall = rectContour(222, 60, 252, 420)
    const rightWall = rectContour(748, 60, 778, 420)
    const boxFrame = makePlaced([topBar, leftWall, rightWall], [222, 60, 778, 420])

    expect(resolveInterlockCollision([topArch], [boxFrame], { stem: 60 })).toBe(true)
    // Whole frame narrowed symmetrically instead of leaving grazing walls untouched.
    expect(boxFrame.target[2] - boxFrame.target[0]).toBeLessThan(778 - 222)
  })

  test('never warps multi-contour non-bar tops (like 糸 in 綦) or 1-corner stacked zigzags (like 弓 in 弮)', () => {
    const leftLeg = rectContour(120, 200, 220, 700)
    const rightLeg = rectContour(780, 200, 880, 700)
    const roof = rectContour(120, 620, 880, 700)
    const topArch = makePlaced([roof, leftLeg, rightLeg], [120, 200, 880, 700])

    // 1-corner zigzag (弓-like): top bar [160..840, 380..440], right corner stem [780..840, 280..440],
    // and second bar directly below left end [160..840, 260..310].
    const zTop = rectContour(160, 380, 840, 440)
    const zRight = rectContour(780, 280, 840, 440)
    const zMid = rectContour(160, 260, 840, 310)
    const origZTop = Float64Array.from(zTop.light)
    const zigzag = makePlaced([zTop, zRight, zMid], [160, 60, 840, 440])

    resolveInterlockCollision([topArch], [zigzag], { stem: 80 })
    expect(Array.from(zigzag.part.contours[0].light)).toEqual(Array.from(origZTop))

    // Multi-contour non-bar top (糸/幺-like): 3 small disjoint strokes in top band.
    const s1 = rectContour(180, 360, 320, 440)
    const s2 = rectContour(440, 360, 560, 440)
    const s3 = rectContour(680, 360, 820, 440)
    const origS1 = Float64Array.from(s1.light)
    const multi = makePlaced([s1, s2, s3], [180, 60, 820, 440])

    resolveInterlockCollision([topArch], [multi], { stem: 80 })
    expect(Array.from(multi.part.contours[0].light)).toEqual(Array.from(origS1))
  })

  test('gates pocket on actual b ink and refuses aggressive symmetrical narrowing on one-sided contact', () => {
    const roof = rectContour(100, 680, 900, 840)
    const leftLeg = rectContour(100, 200, 200, 760)
    const rightLeg = rectContour(800, 200, 900, 760)
    const topArch = makePlaced([roof, leftLeg, rightLeg], [100, 200, 900, 840])

    // b has a tall target box [250..750, 0..340], but its only ink sits at [250..750, 0..180] (below arch legs).
    const emptyTopB = makePlaced([rectContour(250, 0, 750, 180)], [250, 0, 750, 340])
    expect(isInterlockedVerticalPair([topArch], [emptyTopB], { facingY: 20, stem: 80 })).toBe(false)

    // A closed counter (口) has legs on both sides and a floor: no pocket opens downward.
    const counter = makePlaced([roof, leftLeg, rightLeg, rectContour(100, 200, 900, 280)], [100, 200, 900, 840])
    const inside = makePlaced([rectContour(300, 0, 700, 600)], [300, 0, 700, 600])
    expect(isInterlockedVerticalPair([topArch], [inside], { facingY: 20, stem: 80 })).toBe(true)
    expect(isInterlockedVerticalPair([counter], [inside], { facingY: 20, stem: 80 })).toBe(false)

    // One-sided left corner touch only ([195..720, 60..420] touches leftLeg [100..200], far from rightLeg [800..900]).
    const oneSided = makePlaced([
      rectContour(195, 380, 720, 420),
      rectContour(195, 60, 235, 420),
      rectContour(680, 60, 720, 420),
    ], [195, 60, 720, 420])
    const origW = oneSided.target[2] - oneSided.target[0]
    resolveInterlockCollision([topArch], [oneSided], { stem: 60 })
    // A one-sided touch narrows to 0.95 and lowers by 20 units at most.
    expect((oneSided.target[2] - oneSided.target[0]) / origW).toBeGreaterThanOrEqual(0.949)
    expect(oneSided.target[3]).toBeGreaterThanOrEqual(420 - 20.5)
  })

  test.each([
    ['left', 195, 720],
    ['right', 280, 805],
  ])('narrows a %s-side collision toward the uncrowded edge without moving that edge', (side, x0, x1) => {
    const top = makePlaced([
      rectContour(100, 680, 900, 760),
      rectContour(100, 200, 200, 760),
      rectContour(800, 200, 900, 760),
    ], [100, 200, 900, 760])
    const bar = rectContour(x0, 380, x1, 420)
    const lower = makePlaced([
      bar,
      rectContour(x0, 60, x0 + 40, 420),
      rectContour(x1 - 40, 60, x1, 420),
    ], [x0, 60, x1, 420])
    const topTarget = top.target.slice()

    expect(resolveInterlockCollision([top], [lower], { stem: 60 })).toBe(true)
    expect(top.target).toEqual(topTarget)
    expect(lower.target[side === 'left' ? 2 : 0]).toBe(side === 'left' ? x1 : x0)
    expect(lower.target[2] - lower.target[0]).toBeCloseTo((x1 - x0) * 0.95, 5)
    expect(lower.target[1]).toBe(60)
    expect(lower.target[3]).toBe(420)
    expect(lower.part.contours[0]).toBe(bar)
    const upperMask = fill(groupRings([top]), 512, EM_BOX)
    const lowerMask = fill(groupRings([lower]), 512, EM_BOX)
    expect(lowerMask.some((ink, i) => ink && upperMask[i])).toBe(false)
  })

  test('keeps narrowing centered when a one-sided collision cannot be cleared within the bounds', () => {
    const top = makePlaced([
      rectContour(100, 680, 900, 760),
      rectContour(100, 200, 200, 760),
      rectContour(800, 200, 900, 760),
    ], [100, 200, 900, 760])
    const lower = makePlaced([
      rectContour(160, 380, 700, 420),
      rectContour(160, 60, 200, 420),
      rectContour(660, 60, 700, 420),
    ], [160, 60, 700, 420])

    expect(resolveInterlockCollision([top], [lower], { stem: 60 })).toBe(true)
    expect((lower.target[0] + lower.target[2]) / 2).toBe(430)
    expect(lower.target[2] - lower.target[0]).toBeGreaterThanOrEqual(540 * 0.95)
    expect(lower.target[3]).toBeGreaterThanOrEqual(400)
  })

  test('trims the slanted first stroke of 天 to the arch and leaves any other part alone', () => {
    const outline = points => ({ ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light: Float64Array.from(points), heavy: Float64Array.from(points) })
    const contours = [outline([160, 330, 160, 290, 840, 360, 840, 400]), rectContour(130, 180, 870, 220), rectContour(470, 200, 530, 340), rectContour(150, 0, 850, 50), rectContour(470, 40, 530, 190)]
    const arch = makePlaced([rectContour(100, 680, 900, 760), rectContour(100, 250, 220, 760), rectContour(780, 250, 900, 760)], [100, 250, 900, 760])
    const other = makePlaced(contours, [130, 0, 870, 400])
    expect(trimFirstStroke([arch], [other])).toBe(false)
    const piece = tianCut(other.part, '天', 'sans'), tian = { ...other, part: piece }
    expect(inkOverlap([arch], [tian])).toBeGreaterThan(0.01)
    expect(trimFirstStroke([arch], [tian])).toBe(true)
    expect(inkOverlap([arch], [tian])).toBe(0)
    expect(tian.part.contours.slice(1).map(c => Array.from(c.light))).toEqual(piece.contours.slice(1).map(c => Array.from(c.light)))
  })

  test('trims 天 drawn from a bundled form', () => {
    for (const text of ['天', '天\u{E0100}']) expect(firstStrokeTrims(componentParts(text, undefined, 'sans')[0].part)).not.toBeNull()
  })

  test('trims no 天 whose stem cannot be found between its horizontals', () => {
    const contours = [rectContour(160, 340, 840, 400), rectContour(130, 180, 870, 220), rectContour(150, 0, 850, 50), rectContour(470, 40, 530, 200)]
    const piece = tianCut(makePlaced(contours, [130, 0, 870, 400]).part, '天', 'sans')
    expect(firstStrokeTrims(piece)).toBeNull()
  })

  test('caps whole-component narrowing at 0.90 when both arch legs squeeze a full-width frame', () => {
    const roof = rectContour(100, 680, 900, 840)
    const leftLeg = rectContour(100, 200, 260, 760)
    const rightLeg = rectContour(740, 200, 900, 760)
    const topArch = makePlaced([roof, leftLeg, rightLeg], [100, 200, 900, 840])

    // A cornered frame 80 units wider than the opening between the legs, as 门 under 入.
    const frame = makePlaced([
      rectContour(220, 380, 780, 420),
      rectContour(220, 60, 260, 420),
      rectContour(740, 60, 780, 420),
    ], [220, 60, 780, 420])
    const origW = frame.target[2] - frame.target[0]
    resolveInterlockCollision([topArch], [frame], { stem: 60 })
    expect((frame.target[2] - frame.target[0]) / origW).toBeGreaterThanOrEqual(0.899)
  })
})
