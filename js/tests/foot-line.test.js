import { describe, expect, test } from 'bun:test'
import { drawnContours, fill } from '../src/geometry.js'
import { finer, footLine, footMap } from '../src/foot-line.js'
import { footOf, sweptFoot } from '../src/swept-foot.js'

// A stroke 60 thick falling at 35° from a stem to the lower right corner of the em, its end cut square.
const THICK = 60,
  SLOPE = Math.tan((35 * Math.PI) / 180),
  COS = Math.cos((35 * Math.PI) / 180)
const top = (x) => 560 - (x - 300) * SLOPE,
  tall = THICK / COS
const cut = 1000 - THICK * COS * SLOPE
const xs = Array.from({ length: 71 }, (_, i) => 300 + ((cut - 300) * i) / 70)
const stroke = [
  ...xs.map((x) => [x, top(x)]),
  [1000, top(1000)],
  ...xs.map((x) => [x, top(x) - tall]).reverse()
]
const low = Math.min(...stroke.map((p) => p[1])),
  stem = [
    [300, low],
    [360, low],
    [360, 620],
    [300, 620]
  ],
  box = [300, low, 1000, 620],
  n = 160
const mask = fill([stroke.flat(), stem.flat()], n, box)
const redrawn = (style) => {
  const foot = footOf(mask),
    spine = footLine([stroke.flat(), stem.flat()], foot, mask, box, [700 / n, (620 - low) / n], style)
  const points = stroke.filter(([x]) => x > spine.turn),
    press = (x) => x * 0.5
  const map = footMap(spine, { press: (x, y) => [press(x), y], pressed: 0.5, out: press, points, style })
  return { spine, map, points }
}

describe('a foot redrawn along its centre line', () => {
  test('keeps its weight and its reach, and runs out level', () => {
    const { spine, map, points } = redrawn('sans')
    const drawn = points.map(([x, y]) => map(x, y))
    expect(Math.max(...drawn.map((p) => p[0]))).toBeCloseTo(1000, 0)
    expect(Math.min(...drawn.map((p) => p[1]))).toBeGreaterThan(low)
    for (let x = spine.turn + 2.5 * THICK; x < 930; x += 20) {
      // The two points across the stroke from each other.
      const [ax, ay] = map(x, top(x)),
        [bx, by] = map(x - THICK * SLOPE * COS, top(x) - THICK * COS)
      expect(Math.abs(Math.hypot(ax - bx, ay - by) - THICK)).toBeLessThan(2)
    }
    // Bent evenly from its own slope to level at the tip.
    const slopes = [500, 600, 700, 800, 900, 940].map((x) => {
      const [ax, ay] = map(x, top(x)),
        [bx, by] = map(x + 20, top(x + 20))
      return (by - ay) / (bx - ax)
    })
    for (let i = 1; i < slopes.length; i++) expect(slopes[i]).toBeGreaterThan(slopes[i - 1])
    expect(Math.abs(slopes.at(-1))).toBeLessThan(0.06)
  })

  test('runs straight to its toe in a face that draws one', () => {
    const { map } = redrawn('regular')
    const [ax, ay] = map(800, top(800)),
      [bx, by] = map(900, top(900))
    expect((by - ay) / (bx - ax)).toBeLessThan(-0.1)
  })

  test('draws the toe of a straight foot out with its shank', () => {
    const { spine, map } = redrawn('regular'),
      end = spine.line.at(-1)[0]
    const rate = (x) => {
      const [ax, ay] = map(x, top(x)),
        [bx, by] = map(x + 10, top(x + 10))
      return (Math.hypot(bx - ax, by - ay) * COS) / 10
    }
    expect(rate(end - 20)).toBeGreaterThan(1.2)
    expect(rate(end + 10)).toBeGreaterThan(1.2)
    expect(rate(950)).toBeLessThan(rate(end + 10))
  })

  test('runs along the underside of a straight foot to its toe without a dip', () => {
    // A shank half as thick as its toe.
    const swollen = (x) => tall * Math.min(1, 0.5 + Math.max(0, x - 500) / 500)
    const foot = [...xs.map((x) => [x, top(x)]), [1000, top(1000)], ...xs.map((x) => [x, top(x) - swollen(x)]).reverse()]
    const line = [300, 1000].map((x) => [x, top(x) - tall / 3, (x - 300) / COS])
    const spine = { turn: 300, end: 1000, line, thick: THICK }
    const map = footMap(spine, { press: (x, y) => [300 + (x - 300) * 0.4, y], pressed: 0.4, points: foot, style: 'regular' })
    const under = xs.map((x) => map(x, top(x) - swollen(x))),
      lowest = under.reduce((best, p, i) => (p[1] < under[best][1] ? i : best), 0)
    for (let i = 1; i < lowest; i++) {
      const [[ax, ay], [bx, by], [cx, cy]] = under.slice(i - 1, i + 2)
      expect((by - ay) * (cx - ax) - (cy - ay) * (bx - ax)).toBeLessThan(1)
    }
  })

  test('comes as low as it was where its toe is longer than its shank', () => {
    const line = [300, 600].map((x) => [x, top(x) - tall / 2, (x - 300) / COS])
    const map = footMap(
      { turn: 300, end: 1000, line, thick: THICK },
      { press: (x, y) => [300 + (x - 300) * 0.8, y], pressed: 0.8, points: stroke, style: 'regular' }
    )
    expect(Math.abs(Math.min(...stroke.map(([x, y]) => map(x, y)[1])) - low)).toBeLessThan(1)
  })

  test('takes no line from a straight foot that begins in the stem turning into it', () => {
    const lined = (style, falls) => {
      // Columns 60 to 159 of the mask, from the tip: a level foot swelling to its toe.
      const runs = Array.from({ length: 100 }, (_, i) => [120, i < 40 ? 134 : 130])
      falls.forEach((by, i) => (runs[99 - i] = [120 - by, 130 - by]))
      const foot = { runs, tip: 159, end: 160 }
      return footLine([], foot, new Uint8Array(160 * 160), [0, 0, 160, 160], [1, 1], style).line
    }
    expect(lined('regular', [8, 6, 4, 2])).toBeDefined()
    expect(lined('regular', [110, 70, 30])).toBeUndefined()
    expect(lined('sans', [110, 70, 30])).toBeDefined()
  })

  test('stands at the same place whether its weight is drawn in or still to come', () => {
    const outline = (points) => ({
      ops: points.map((_, i) => [i ? 'L' : 'M', 1, false]),
      light: Float64Array.from(points.flat()),
      heavy: Float64Array.from(points.flatMap(([x, y]) => [x + 20, y + 30]))
    })
    const bar = [
      [300, 590],
      [900, 590],
      [900, 640],
      [300, 640]
    ]
    const contours = [outline(stem), outline(bar), outline(stroke)]
    const half = contours.map((c) => {
      const mid = c.light.map((v, i) => (v + c.heavy[i]) / 2)
      return { ...c, light: mid, heavy: mid }
    })
    const swept = (contours, weight) => {
      const p = { part: { contours }, source: box, target: box, native: 1000, origin: 'x', weight }
      return sweptFoot(
        p,
        650,
        {
          STEM_SPAN: 90,
          STEM_CURVE: [
            [60, 30],
            [40, 20]
          ]
        },
        'sans'
      )
        .flatMap(drawnContours)
        .flatMap((points) => [...points])
    }
    const drawn = swept(contours, [0.5, 0.5]),
      baked = swept(half, [0, 0])
    expect(drawn.length).toBe(baked.length)
    expect(Math.max(...drawn.map((v, i) => Math.abs(v - baked[i])))).toBeLessThan(0.5)
  })

  test('cuts a segment that only its heavy outline brings onto the foot, and one a contour opens on', () => {
    const line = {
      ops: [
        ['M', 1, false],
        ['L', 1, false]
      ],
      light: Float64Array.of(0, 0, 0, 90),
      heavy: Float64Array.of(50, 0, 50, 90)
    }
    expect(finer(line, [1, 1], ([x]) => x > 40).ops.length).toBeGreaterThan(8)
    const curve = finer(
      {
        ops: [
          ['Q', 2, false],
          ['L', 1, false]
        ],
        light: Float64Array.of(50, 60, 100, 0, 0, 0),
        heavy: Float64Array.of(50, 60, 100, 0, 0, 0)
      },
      [1, 1],
      () => true
    )
    expect(curve.ops[0][0]).toBe('M')
    expect([...curve.light.slice(0, 2)]).toEqual([0, 0])
  })

  test('keeps its own weight in a cell half as wide', () => {
    const outline = (points) => ({
      ops: points.map((_, i) => [i ? 'L' : 'M', 1, false]),
      light: Float64Array.from(points.flat()),
      heavy: Float64Array.from(points.flat())
    })
    const bar = [
      [300, 590],
      [900, 590],
      [900, 640],
      [300, 640]
    ]
    const contours = [outline(stem), outline(bar), outline(stroke)]
    const p = {
      part: { contours },
      source: box,
      target: [300, box[1], 650, box[3]],
      native: 1000,
      origin: 'x',
      weight: [0, 0]
    }
    const parts = sweptFoot(
      p,
      475,
      {
        STEM_SPAN: 90,
        STEM_CURVE: [
          [60, 30],
          [40, 20]
        ]
      },
      'sans'
    )
    const drawn = parts
      .flatMap(drawnContours)
      .sort(
        (a, b) => Math.max(...b.filter((_, i) => i % 2 === 0)) - Math.max(...a.filter((_, i) => i % 2 === 0))
      )[0]
    for (const x of [600, 620, 640]) {
      const ys = []
      for (let i = 0; i < drawn.length; i += 2) {
        const [ax, ay, bx, by] = [
          drawn[i],
          drawn[i + 1],
          drawn[(i + 2) % drawn.length],
          drawn[(i + 3) % drawn.length]
        ]
        if (ax <= x !== bx <= x) ys.push(ay + ((x - ax) / (bx - ax)) * (by - ay))
      }
      expect(Math.abs(Math.max(...ys) - Math.min(...ys) - THICK)).toBeLessThan(1)
    }
  })

  const endsInAHook = (ring, style) => {
    const floor = Math.min(...ring.map((p) => p[1])),
      frame = [300, floor, 1000, 620]
    const outline = [ring.flat(), [300, floor, 360, floor, 360, 620, 300, 620]],
      ink = fill(outline, n, frame)
    return !footLine(outline, footOf(ink), ink, frame, [700 / n, (620 - floor) / n], style).line
  }

  test('takes no stroke that swells as it comes down for a hook', () => {
    // 长 in Woodblock: a hairline at its head, more than twice as thick where its end begins.
    const at = [0, 0.5, 0.67, 1],
      tall = [20, 45, 110, 6]
    const tallAt = (t) => {
      const k = Math.max(
        1,
        at.findIndex((a) => a >= t)
      )
      return tall[k - 1] + ((tall[k] - tall[k - 1]) * (t - at[k - 1])) / (at[k] - at[k - 1])
    }
    const edge = (side) =>
      Array.from({ length: 71 }, (_, i) => [300 + 10 * i, 560 - 480 * (i / 70) ** 0.8 + (side * tallAt(i / 70)) / 2])
    expect(endsInAHook([...edge(1), ...edge(-1).reverse()], 'woodblock')).toBe(false)
  })

  test('keeps a hook lower than the stroke it ends', () => {
    // 气 in Sans: a short foot under a steep stem, whose hook turns up less high than the foot begins.
    const ring = [849, 620, 871, 186, 880, 140, 893, 97, 906, 70, 928, 50, 945, 50, 954, 66, 958, 101, 963, 140]
    ring.push(998, 112, 998, 85, 989, 39, 976, 16, 950, 0, 919, 0, 893, 12, 871, 27, 818, 232, 814, 620)
    const points = Array.from({ length: ring.length / 2 }, (_, i) => ring.slice(2 * i, 2 * i + 2))
    expect(endsInAHook(points, 'sans')).toBe(true)
  })
})
