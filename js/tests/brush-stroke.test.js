import { describe, expect, test } from 'bun:test'
import { drawnContours } from '../src/geometry.js'
import { cutStroke, strokeMap } from '../src/brush-stroke.js'
import { sweptFoot } from '../src/swept-foot.js'
import strokes from './fixtures/swept-strokes.json'

// `fixtures/swept-strokes.json`: the glyph each face puts round the lower left of ⿺X口 (麥 of ⿺麥牟), as it is placed, and
// where 口 starts (`edge`).
const C = {
  STEM_SPAN: 90,
  STEM_CURVE: [
    [70, 0],
    [40, 0]
  ]
}
const pairs = (points) =>
  Array.from({ length: points.length / 2 }, (_, i) => [points[2 * i], points[2 * i + 1]])
const right = (ring) => Math.max(...ring.map((p) => p[0]))
const swept = (style, { edge, source, target, weight, native, contours }) =>
  sweptFoot({ part: { contours }, source, target, weight, native, origin: 'x' }, edge, C, style)
    .flatMap(drawnContours)
    .map(pairs)

/** The ㇏ of a drawing read down a hundred columns of the outline that holds its tip, from the share `from`
 *  of its width, short of its cut end: the greatest turn of its upper edge in degrees from one stretch of four
 *  columns to the next, the greatest rise of that edge in shares of the width, and the deepest dip on either
 *  side of its thickest column, in shares of its thickness. */
function measured(rings, from) {
  const ring = rings.reduce((a, b) => (right(b) > right(a) ? b : a)),
    x0 = Math.min(...ring.map((p) => p[0])),
    column = (right(ring) - x0) / 100
  const rows = Array.from({ length: 100 }, (_, i) => {
    const x = x0 + (i + 0.5) * column,
      ys = []
    ring.forEach(([bx, by], j) => {
      const [ax, ay] = ring.at(j - 1)
      if (ax <= x !== bx <= x) ys.push(ay + ((x - ax) / (bx - ax)) * (by - ay))
    })
    return [Math.max(...ys), Math.min(...ys)]
  })
  const way = (i) => Math.atan2(rows[i + 4][0] - rows[i][0], 4 * column)
  let turn = 0,
    rise = 0,
    lowest = Infinity
  for (let i = from; i < 84; i++) turn = Math.max(turn, (Math.abs(way(i + 4) - way(i)) * 180) / Math.PI)
  for (let i = from; i < 92; i++) {
    lowest = Math.min(lowest, rows[i][0])
    rise = Math.max(rise, (rows[i][0] - lowest) / (100 * column))
  }
  const thick = rows.slice(from, 92).map(([top, low], i) => (top - low) * Math.cos(way(from + i - 2))),
    most = Math.max(...thick),
    heel = thick.indexOf(most)
  const dips = (list) => {
    let high = 0
    return Math.max(0, ...list.map((t) => (high = Math.max(high, t)) - t))
  }
  return {
    turn,
    rise,
    dip: Math.max(dips(thick.slice(0, heel + 1)), dips(thick.slice(heel).reverse())) / most,
    heel: (from + heel) / 100
  }
}

describe('a ㇏ drawn out under another part', () => {
  for (const [style, glyphs] of Object.entries(strokes))
    for (const [char, glyph] of Object.entries(glyphs))
      test(`is one written stroke in ${style} ${char}`, () => {
        // The brush faces draw it as an outline of its own, read from its crossing on, and so do the others where
        // it is free of other strokes; else they join it to the strokes on its left.
        const brush = style === 'fangsong' || style === 'regular',
          whole =
            brush ||
            (style === 'pen-writing'
              ? !'之休'.includes(char)
              : style !== 'woodblock' && '反攵'.includes(char)),
          { turn, rise, dip, heel } = measured(swept(style, glyph), whole ? 30 : 60)
        expect(turn).toBeLessThan(8)
        expect(dip).toBeLessThan(0.05)
        // Woodblock's own ㇏ turns up to its end.
        expect(rise).toBeLessThan(style === 'woodblock' ? 0.05 : 0.01)
        if (brush) {
          expect(heel).toBeGreaterThan(0.55)
          expect(heel).toBeLessThan(0.8)
        }
      })

  const outline = (light, heavy = light) => ({
    ops: light.map((_, i) => [i ? 'L' : 'M', 1, false]),
    light: Float64Array.from(light.flat()),
    heavy: Float64Array.from(heavy.flat())
  })

  test('is looked for once round an outline', () => {
    // Corners only beside the tip, and two edges on one line.
    const notched = [
      [0, 0],
      [1000, 0],
      [1000, 20],
      [980, 20],
      [980, 40],
      [1000, 40],
      [1000, 1000],
      [0, 1000]
    ]
    expect(cutStroke([outline(notched)], (l) => l).rest).toEqual([])
    const level = [
      [500, 500],
      [520, 380],
      [600, 0],
      [400, 0],
      [480, 620],
      [0, 620],
      [0, 1000],
      [900, 1000],
      [900, 500]
    ]
    expect(() => cutStroke([outline(level)], (l) => l)).not.toThrow()
  })

  test('keeps a broad flat head as it is', () => {
    const stroke = [
        [0, 380],
        [43, 372],
        [40, 340],
        [72, 290],
        [180, 150],
        [260, 75],
        [350, 20],
        [350, 12],
        [225, 8],
        [85, 205],
        [22, 340],
        [0, 372]
      ],
      map = strokeMap(stroke, 0, 460),
      [left, corner, neck] = stroke.slice(0, 3).map(([x, y]) => map(x, y))
    expect(Math.hypot(corner[0] - left[0], corner[1] - left[1]) / Math.hypot(43, 8)).toBeCloseTo(1, 1)
    expect(Math.hypot(corner[0] - neck[0], corner[1] - neck[1]) / Math.hypot(3, 32)).toBeCloseTo(1, 1)
  })

  test('finds no stroke where the points of the outline enclose nothing', () => {
    for (const points of [
      [0, 0, 50, 100, 100, 0, 50, -100, 0, 0],
      [0, 100, 100, 100, 100, 0, 0, 0, 0, 100]
    ]) {
      const loop = {
        ops: [
          ['M', 1, false],
          ['Q', 2, false],
          ['Q', 2, false]
        ],
        light: points,
        heavy: points
      }
      expect(cutStroke([loop], (l) => l)).toBeNull()
    }
  })

  test('passes over an outline of a single point', () => {
    const stroke = [
      [0, 100],
      [500, 0],
      [500, 40],
      [0, 140]
    ]
    expect(
      cutStroke(
        [
          outline(stroke),
          outline([
            [50, 50],
            [50, 50]
          ])
        ],
        (l) => l
      ).rest
    ).toEqual([])
    expect(
      cutStroke(
        [
          outline([
            [50, 50],
            [50, 50]
          ])
        ],
        (l) => l
      )
    ).toBeNull()
  })

  test('keeps a point that only the heavy outline moves', () => {
    const light = [
        [0, 0],
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100]
      ],
      heavy = [
        [0, 0],
        [50, -100],
        [100, 0],
        [100, 100],
        [0, 100]
      ]
    const { stroke } = cutStroke([outline(light, heavy)], (_, h) => h)
    expect(Math.min(...stroke.map((seg) => seg.d.at(-1)[1]))).toBe(-100)
  })
})
