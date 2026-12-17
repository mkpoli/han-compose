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

  it('leaves the join under a last stroke that slants, as 彡 ends', async () => {
    const [above, below] = await bands('sans', '⿱彡金')
    expect(below.top).toBeLessThan(above.foot)
  })

  it('stops at the lower of two thin strokes', () => {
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
    const above = cut(
      [0, 105, 200, 135],
      [
        [0, 105, 200, 105, 200, 115, 0, 115],
        [0, 125, 200, 125, 200, 135, 0, 135]
      ]
    )
    const below = cut([0, 0, 200, 100], [[0, 0, 200, 0, 100, 100]], -50)
    const composer = Object.assign(Object.create(Composer.prototype), { C: { STRETCH: 2 } })
    expect(composer.closed([below], [above])).toBe(true)
    expect(below.target[3]).toBeCloseTo(110)
  })

  it('still joins a peak the donor drew into its bar', async () => {
    const [bar, below] = await bands('woodblock', '⿱一夫')
    expect(below.top).toBeLessThan(bar.foot)
  })
})
