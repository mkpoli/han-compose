import { expect, it } from 'bun:test'
import { Composer, designedSources } from '../src/compose.js'
import { xiaoHook } from '../src/xiao-forms.js'
import { pointsBox } from '../src/geometry.js'
import { constants } from './fixtures/small-export.js'
// Sans and Serif records from exports 6290a89809fd-sans-compose-layout-v4-f7
// and 6290a89809fd-serif-compose-layout-v4-serif-f7.
import fixtures from './fixtures/xiao-forms.json'

const composer = (fontStyle, options = {}) => new Composer({
  manifest: { constants },
  rec: key => fixtures[fontStyle].recs[key] ?? null,
  hosts: (key, place) => key === '小' && place === 'T' ? fixtures[fontStyle].hosts : [],
  places: key => key === '小' ? ['T'] : [],
}, { fontStyle, ...options })
const box = glyph => pointsBox(glyph.contours.flatMap(contour => [...contour.light]))

it('reads the leftward hook of 小 vs hookless 𡭔 across sans and serif', () => {
  for (const style of ['sans', 'serif']) {
    const c = composer(style)
    const xiao = c.glyph('小'), straight = c.glyph('𡭔')
    const hooked = xiaoHook(xiao, box(xiao)), hookless = xiaoHook(straight, box(straight))
    expect(hooked).not.toBeNull()
    expect(hookless).not.toBeNull()
    expect(hooked).toBeGreaterThan(hookless + 0.08)
    expect(c.xiaoScale()).not.toBeNull()
  }
})

it('rejects hookless 尙 for ⿱小冋 and accepts it for ⿱𡭔冋, and checks every position in the tree', () => {
  for (const style of ['sans', 'serif']) {
    const c = composer(style)
    expect(c.hasXiao(c.parse('⿱小冋'))).toBe(true)
    expect(c.hasXiao(c.parse('⿱𡭔冋'))).toBe(true)
    expect(c.hasXiao(c.parse('⿱幺小'))).toBe(true)
    expect(c.hasXiao(c.parse('⿰亻𡭔'))).toBe(true)
    expect(c.hasXiao(c.parse('⿴囗小'))).toBe(true)
    expect(c.hasXiao(c.parse('⿻小二'))).toBe(true)
    expect(c.hasXiao(c.parse('⿰木口'))).toBe(false)
    expect(c.xiaoAgreesIn(c.glyph('小'), '小')).toBe(true)
    expect(c.xiaoAgreesIn(c.glyph('𡭔'), '小')).toBe(false)
    expect(c.xiaoAgreesIn(c.glyph('𡭔'), '𡭔')).toBe(true)
    expect(c.xiaoAgreesIn(c.glyph('小'), '𡭔')).toBe(false)
    expect(c.xiaoGlyph(c.parse('⿱小冋'), '尙')).toBeNull()
    expect(c.xiaoGlyph(c.parse('⿱𡭔冋'), '尙')).toBe('尙')
  }
})

it('rejects hookless top-小 host 𪨃 in sans while keeping hooked 尖', () => {
  const c = composer('sans')
  const byHost = Object.fromEntries(fixtures.sans.hosts.map(h => [h.h, h]))
  expect(c.hostXiaoAgrees(byHost['𪨃'], '小')).toBe(false)
  expect(c.hostXiaoAgrees(byHost['尖'], '小')).toBe(true)
  expect(c.hostXiaoAgrees(byHost['𪨃'], '𡭔')).toBe(true)
  expect(c.hostXiaoAgrees(byHost['尖'], '𡭔')).toBe(false)
})

it('preloads 小 and 𡭔 when a description has 小 or 𡭔 in any position', () => {
  const c = composer('sans')
  for (const seq of ['⿱小冋', '⿱𡭔冋', '⿱幺小', '⿰亻𡭔', '⿴囗小', '⿻𡭔二']) {
    const sources = designedSources(c.parse(seq), 'sans')
    expect(sources).toContain('小')
    expect(sources).toContain('𡭔')
  }
})
