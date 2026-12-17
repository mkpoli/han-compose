import { describe, expect, it } from 'bun:test'
import exports from '../examples/font-mixer/exports.json' with { type: 'json' }
import { compose } from '../src/loader.js'
import { sourceFor } from '../src/source.js'

/** The top and foot of each drawn part, y pointing down. */
async function bands(style, sequence) {
  const source = sourceFor(sequence, { base: exports[style], fontStyle: style })
  await source.ready()
  const drawing = await compose(source, sequence, { fontStyle: style })
  return drawing.parts.map(({ d }) => {
    const ys = [...d.matchAll(/-?[\d.]+[ ,](-?[\d.]+)/g)].map(match => Number(match[1]))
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
    ['pen-writing', '⿱一𧘇'],
  ])
    it(`ends inside the bar: ${sequence} in ${style}`, async () => {
      const [bar, below] = await bands(style, sequence)
      expect(below.top).toBeGreaterThan(bar.top)
    })

  for (const [style, sequence] of [
    ['woodblock', '⿱一天'],
    ['regular', '⿱一工'],
    ['pen-writing', '⿱一王'],
    ['regular', '⿱一米'],
  ])
    it(`stays below the bar when led by one or by dots: ${sequence} in ${style}`, async () => {
      const [bar, below] = await bands(style, sequence)
      expect(below.top).toBeGreaterThan(bar.foot)
    })

  it('still joins a peak the donor drew into its bar', async () => {
    const [bar, below] = await bands('woodblock', '⿱一夫')
    expect(below.top).toBeLessThan(bar.foot)
  })
})
