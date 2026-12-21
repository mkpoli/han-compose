import { describe, expect, it } from 'bun:test'
import exports from '../examples/font-mixer/exports.json' with { type: 'json' }
import { Composer } from '../src/compose.js'
import { compose } from '../src/loader.js'
import { sourceFor } from '../src/source.js'

const origins = async (style, sequence) => {
  const source = sourceFor(sequence, { base: exports[style], fontStyle: style })
  await source.ready()
  return (await compose(source, sequence, { fontStyle: style })).parts.map((part) => part.origin)
}

describe('乚 through a body under another part', () => {
  for (const style of ['sans', 'serif'])
    for (const sequence of ['⿱艹⿻乚北', '⿱宀⿻乚北'])
      it(`assembles it in ${sequence} in ${style} where the only cut is narrow`, async () => {
        const drawn = await origins(style, sequence)
        expect(drawn).toContain('glyph 乚')
        expect(drawn).toContain('glyph 北')
      })

  it('keeps the cut where the export has no glyph of the body', async () => {
    const glyph = Composer.prototype.glyph
    Composer.prototype.glyph = function (char, ...rest) {
      return char === '北' ? null : glyph.call(this, char, ...rest)
    }
    try {
      expect(await origins('serif', '⿱艹⿻乚北')).toContain('learned 𣃿')
    } finally {
      Composer.prototype.glyph = glyph
    }
  })
})
