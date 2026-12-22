import { expect, it } from 'bun:test'
import exports from '../examples/font-mixer/exports.json' with { type: 'json' }
import { compose } from '../src/loader.js'
import { sourceFor } from '../src/source.js'

it('flanks the four small 人 on both sides of the central 夾 stem in ⿱亠⿻人⿱从丛 (#815)', async () => {
  const seq = '⿱亠⿻人⿱从丛'
  for (const style of ['regular', 'pen-writing', 'woodblock', 'fangsong', 'sans']) {
    const src = sourceFor(seq, { base: exports[style], fontStyle: style })
    await src.ready()
    const res = await compose(src, seq, { fontStyle: style })
    const rens = res.parts.filter(p => p.origin === 'glyph 人')
    // 4 flanking small 人 around the central ㇯㇯夾从一 stem
    expect(rens.length).toBe(4)
    const xs = rens.map(p => p.box[0] + p.box[2] / 2)
    const mid = (Math.min(...xs) + Math.max(...xs)) / 2
    expect(xs.filter(x => x < mid).length).toBe(2)
    expect(xs.filter(x => x > mid).length).toBe(2)
    const bar = res.parts.find(p => p.origin === 'glyph 一')
    expect(bar).toBeDefined()
  }
}, 30000)

it('preserves separate: true leaf grouping for ⿱亠⿻人⿱从丛 (#815)', async () => {
  const seq = '⿱亠⿻人⿱从丛'
  const src = sourceFor(seq, { base: exports.regular, fontStyle: 'regular' })
  await src.ready()
  const res = await compose(src, seq, { fontStyle: 'regular', separate: true })
  const leaves = new Set(res.parts.map(p => p.leaf).filter(l => l !== undefined))
  // 4 leaves in tree: 亠, 人, 从, 丛
  expect(leaves.size).toBe(4)
}, 30000)
