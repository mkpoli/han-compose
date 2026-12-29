import { describe, expect, it } from 'bun:test'
import exports from '../examples/font-mixer/exports.json' with { type: 'json' }
import { Composer } from '../src/compose.js'
import { compose } from '../src/loader.js'
import { sourceFor } from '../src/source.js'

/** The top and foot of each drawn part, y pointing down. */
async function bands(style, sequence) {
  const source = sourceFor(sequence, { base: exports[style], fontStyle: style })
  await source.ready()
  const drawing = await compose(source, sequence, { fontStyle: style })
  return drawing.parts.map(({ d }) => {
    const ys = [...d.matchAll(/-?[\d.]+[ ,](-?[\d.]+)/g)].map((match) => Number(match[1]))
    return { top: Math.min(...ys), foot: Math.max(...ys) }
  })
}

describe('a part raised to a flat bar above it', () => {
  for (const [style, sequence] of [
    ['woodblock', '⿱一大'],
    ['sans', '⿱一令'],
    ['sans', '⿱一金'],
    ['serif', '⿱一木'],
    ['fangsong', '⿱一水'],
    ['pen-writing', '⿱一木'],
    ['pen-writing', '⿱一𧘇']
  ])
    it(`ends inside the bar: ${sequence} in ${style}`, async () => {
      const [bar, below] = await bands(style, sequence)
      expect(below.top).toBeGreaterThan(bar.top)
    })

  for (const [style, sequence] of [
    ['woodblock', '⿱一天'],
    ['regular', '⿱一工'],
    ['pen-writing', '⿱一王'],
    ['regular', '⿱一米']
  ])
    it(`stays below the bar when led by one or by dots: ${sequence} in ${style}`, async () => {
      const [bar, below] = await bands(style, sequence)
      expect(below.top).toBeGreaterThan(bar.foot)
    })

  // The bar above is the last stroke of a taller part, so the two are told apart by the foot of it.
  for (const [style, sequence] of [
    ['fangsong', '⿱亠木'],
    ['fangsong', '⿱亠水'],
    ['sans', '⿱二木'],
    ['regular', '⿱工木'],
    ['pen-writing', '⿱亠王']
  ])
    it(`reaches no further than the bar a taller part ends in: ${sequence} in ${style}`, async () => {
      const [above, below] = await bands(style, sequence)
      expect(below.top).toBeGreaterThan(above.foot - (above.foot - above.top) / 4)
    })

  for (const [style, sequence, share] of [
    ['fangsong', '⿱士大', 0.2],
    ['woodblock', '⿱士大', 0.1],
    ['sans', '⿱士金', 0.2],
    ['pen-writing', '⿱士火', 0.2],
    ['sans', '⿱志金', 0.1],
    ['fangsong', '⿱吉金', 0.1],
    ['regular', '⿱志金', 0.1],
    ['regular', '⿱吉金', 0.1],
    ['regular', '⿱心金', 0.25],
    ['regular', '⿱日金', 0.25],
    ['pen-writing', '⿱志金', 0.1]
  ])
    it(`ends at a last stroke shorter than the ones above it, or curved: ${sequence} in ${style}`, async () => {
      const [above, below] = await bands(style, sequence)
      expect(below.top).toBeGreaterThan(above.foot - share * (above.foot - above.top))
    })

  for (const [style, sequence] of [
    ['sans', '⿱彡金'],
    ['sans', '⿱彡心'],
    ['sans', '⿱彡人'],
    ['regular', '⿱彡金'],
    ['pen-writing', '⿱彡金'],
    ['pen-writing', '⿱彡合']
  ])
    it(`ends under a last stroke that slants: ${sequence} in ${style}`, async () => {
      const source = sourceFor(sequence, { base: exports[style], fontStyle: style })
      await source.ready()
      const [above, below] = (await compose(source, sequence, { fontStyle: style })).parts.map(({ d }) =>
        d
          .split('Z')
          .map((contour) =>
            [...contour.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((match) => [
              Number(match[1]),
              Number(match[2])
            ])
          )
      )
      const [x, top] = below.flat().reduce((peak, point) => (point[1] < peak[1] ? point : peak))
      const crossings = above.flatMap((points) =>
        points.flatMap(([x0, y0], i) => {
          const [x1, y1] = points[(i + 1) % points.length]
          return x0 <= x !== x1 <= x ? [y0 + ((x - x0) / (x1 - x0)) * (y1 - y0)] : []
        })
      )
      expect(top).toBeGreaterThan(Math.max(...crossings) - 5)
    })

  describe('read from bare outlines', () => {
    const cut = (box, points, gap) => ({
      origin: 'learned 大',
      gap,
      source: box,
      target: [...box],
      weight: [0, 0],
      part: {
        box,
        contours: points.map((p) => ({ ops: [], light: Float64Array.from(p), heavy: Float64Array.from(p) }))
      }
    })
    /** How high a peak of 100 is raised under `above`, by a donor that drew the two 50 into each other. */
    const raised = (...above) => {
      const below = cut([0, 0, 200, 100], [[0, 0, 200, 0, 100, 100]], -50)
      const composer = Object.assign(Object.create(Composer.prototype), { C: { STRETCH: 2 } })
      expect(composer.closed([below], above)).toBe(true)
      return below.target[3]
    }
    const rect = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1]

    it('stops at the lower of two thin strokes', () => {
      expect(raised(cut([0, 105, 200, 135], [rect(0, 105, 200, 115), rect(0, 125, 200, 135)]))).toBeCloseTo(
        110
      )
    })

    it('reads a stem drawn as overlapping outlines as one stem', () => {
      const pieces = [rect(90, 105, 110, 180), rect(90, 115, 110, 205), rect(0, 190, 200, 200)]
      expect(raised(cut([0, 105, 200, 205], pieces))).toBeCloseTo(155)
      const boxes = [
        [90, 105, 110, 180],
        [90, 115, 110, 205],
        [0, 190, 200, 200]
      ]
      expect(raised(...boxes.map((box, i) => cut(box, [pieces[i]])))).toBeCloseTo(155)
    })
  })

  // The donor drew the lower part up into a hollow that the part above it here has not.
  for (const [style, sequence] of [
    ['pen-writing', '⿱秦土'],
    ['pen-writing', '⿱附土'],
    ['regular', '⿱叩金'],
    ['woodblock', '⿱叩金']
  ])
    it(`is not raised into ink: ${sequence} in ${style}`, async () => {
      const [above, below] = await bands(style, sequence)
      expect(below.top).toBeGreaterThan(above.foot)
    })

  it('still joins a peak the donor drew into its bar', async () => {
    const [bar, below] = await bands('woodblock', '⿱一夫')
    expect(below.top).toBeLessThan(bar.foot)
  })
})
