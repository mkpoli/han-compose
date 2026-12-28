// A drawing whose strokes grow over the edge of the picture is brought back inside it as a whole.
import { expect, it } from 'bun:test'
import exports from '../examples/font-mixer/exports.json' with { type: 'json' }
import { compose } from '../src/loader.js'
import { sourceFor } from '../src/source.js'

for (const [style, sequence] of [['woodblock', '⿰亻东'], ['woodblock', '⿰亻车'], ['woodblock', '⿱冂夕']])
  it(`keeps ${sequence} in ${style} inside the picture`, async () => {
    const source = sourceFor(sequence, { base: exports[style], fontStyle: style })
    await source.ready()
    const { d } = await compose(source, sequence, { fontStyle: style })
    const at = [...d.matchAll(/-?[\d.]+/g)].map(match => Number(match[0]))
    expect(Math.min(...at)).toBeGreaterThanOrEqual(0)
    expect(Math.max(...at)).toBeLessThanOrEqual(1000)
  })
