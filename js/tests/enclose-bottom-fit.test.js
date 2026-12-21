import { expect, it } from 'bun:test'
import exports from '../examples/font-mixer/exports.json' with { type: 'json' }
import { compose } from '../src/loader.js'
import { sourceFor } from '../src/source.js'

it('keeps 𠯃 inner 口 inside 凵 across Woodblock, Fangsong, and Pen in ⿰魚⿳⺊⿴囗金⿱田𠯃 (#601)', async () => {
  const seq = '⿰魚⿳⺊⿴囗金⿱田𠯃'
  for (const style of ['woodblock', 'fangsong', 'pen-writing']) {
    const src = sourceFor(seq, { base: exports[style], fontStyle: style })
    await src.ready()
    const res = await compose(src, seq, { fontStyle: style })
    const kan = res.parts.find(p => p.origin === 'glyph 凵')
    const kou = res.parts.find(p => p.origin === 'glyph 口')
    expect(kan).toBeDefined()
    expect(kou).toBeDefined()
    const [kx0, , kw] = kan.box
    const [mx0, , mw] = kou.box
    expect(mx0).toBeGreaterThanOrEqual(kx0 - 1)
    expect(mx0 + mw).toBeLessThanOrEqual(kx0 + kw + 1)
  }
}, 30000)
