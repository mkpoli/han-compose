import { expect, it } from 'bun:test'
import { Composer, designedSources } from '../src/compose.js'
import { drawnBox, groupRings, partInk, svgPath, union } from '../src/geometry.js'
import { groupParts } from '../src/group-parts.js'
import { constants, records } from './fixtures/small-export.js'
import fixture from './fixtures/fire-ba-faces.json'

const styles = Object.keys(fixture.faces)
const regions = [[40, -80, 960, 840], [40, 400, 960, 840], [480, 200, 960, 520]]
const store = (style = 'sans', { exclude = [], separate = false, missing = [], change = false } = {}) => {
  const custom = structuredClone(fixture.faces[style])
  for (const ch of missing) delete custom[ch]
  if (change) custom[style === 'fangsong' ? '癸' : '癶'].G.p.reverse()
  return new Composer({
    manifest: { constants, spelled: [] }, layout: null, missing: new Set(),
    rec: key => custom[key] ?? records[key] ?? null,
    hosts: () => [], places: () => [],
  }, { fontStyle: style, exclude, separate })
}
const boxOf = parts => union(parts.map(drawnBox))

it('preloads native donors for both operand orders, including nested overlays', () => {
  for (const style of styles) for (const pair of [['⿻', '火', '丷'], ['⿻', '丷', '火']]) {
    for (const tree of [pair, ['⿱', pair, '豆'], ['⿰', '舟', ['⿳', '火', pair, '虫']]]) {
      const needed = designedSources(tree, style)
      expect(needed).toContain('人')
      expect(needed).toContain('癶')
      if (style === 'fangsong') expect(needed).toContain('癸')
    }
  }
})

it('retains the 癶 shape proxy for tucking 豆 and 目 under either operand order', () => {
  for (const style of styles) for (const pair of [['⿻', '火', '丷'], ['⿻', '丷', '火']]) {
    expect(store(style).shapeProxy(pair)).toBe('癶')
    expect(store(style, { exclude: ['癶'] }).shapeProxy(pair)).toBeNull()
  }
})

it('cuts native half-size flanks in every face and preserves the 人 footprint', () => {
  for (const style of styles) for (const region of regions) {
    const composer = store(style)
    const parts = composer.fireBaOverlay(['火', '丷'], region)
    expect(parts).toHaveLength(5)
    expect(parts.slice(1).every(p => p.origin === `overlay ${style === 'fangsong' ? '癸' : '癶'}`)).toBe(true)
    expect(svgPath([parts[0]])).toBe(svgPath([composer.place(composer.glyph('人'), region, composer.ink('人'), 'overlay 人')]))
    const frame = drawnBox(parts[0]), total = boxOf(parts)
    total.forEach((value, i) => expect(value).toBeCloseTo(frame[i], 5))
    // The cuts keep both masters, native stroke width metadata, and their own ink measure.
    for (const p of parts.slice(1)) {
      expect(p.native).toBe(partInk(p.part))
      for (const c of p.part.contours) {
        expect(c.light.length).toBe(c.heavy.length)
        expect(c.light.every(Number.isFinite)).toBe(true)
        expect(c.heavy.every(Number.isFinite)).toBe(true)
      }
    }
    // Distinct native ticks carry the donor's individual brush heads.
    expect(Array.from(parts[2].part.contours[0].light)).not.toEqual(Array.from(parts[4].part.contours[0].light))
  }
})

it('keeps compact, separated flank pairs close to each face’s sweeps', () => {
  for (const style of styles) for (const region of regions) {
    const parts = store(style).fireBaOverlay(['火', '丷'], region)
    const [frame, left, right, upperLeft, upperRight] = parts
    const width = frame.target[2] - frame.target[0], height = frame.target[3] - frame.target[1]
    for (const [lower, upper] of [[left, upperLeft], [right, upperRight]]) {
      expect(lower.target[3]).toBeLessThan(upper.target[1])
      for (const p of [lower, upper]) {
        const w = p.target[2] - p.target[0], h = p.target[3] - p.target[1]
        expect(w / width).toBeGreaterThanOrEqual(0.16)
        expect(h / height).toBeLessThanOrEqual(0.211)
        // The nearest sampled ink on the flank lies within 4.5% of the arch width.
        const arch = groupRings([frame], 24).flatMap(r => Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]]))
        const flank = groupRings([p], 24).flatMap(r => Array.from({ length: r.length / 2 }, (_, i) => [r[i * 2], r[i * 2 + 1]]))
        const distance = Math.min(...flank.map(([x, y]) => Math.min(...arch.map(([a, b]) => Math.hypot(x - a, y - b)))))
        expect(distance / width).toBeLessThan(0.045)
      }
    }
  }
})

it('keeps 火 and 丷 leaf ownership when operands reverse', () => {
  for (const style of styles) {
    const composer = store(style, { separate: true })
    for (const pair of [['火', '丷'], ['丷', '火']]) {
      const parts = composer.fireBaOverlay(pair, regions[0])
      expect(parts.map(p => p.leaf)).toEqual(pair[0] === '火' ? [0, 0, 0, 1, 1] : [0, 0, 1, 1, 1])
      expect(parts.filter(p => pair[p.leaf] === '火')).toHaveLength(3)
      expect(parts.filter(p => pair[p.leaf] === '丷')).toHaveLength(2)
    }
  }
})

it('uses safe local fallback strokes for missing, excluded, or changed 癶 exports', () => {
  for (const style of styles) for (const options of [{ missing: ['癶', '癸'] }, { exclude: ['癶', '癸'] }, { change: true }]) {
    const parts = store(style, options).fireBaOverlay(['火', '丷'], regions[0])
    expect(parts).toHaveLength(5)
    expect(parts.slice(1).every(p => p.origin === 'overlay 丷')).toBe(true)
  }
  // A native cut does not depend on the full-em 丷 glyph being available.
  expect(store('woodblock', { missing: ['丷'] }).fireBaOverlay(['火', '丷'], regions[0])).toHaveLength(5)
  for (const options of [{ missing: ['人'] }, { exclude: ['人'] }, { missing: ['癶', '丷'] }, { exclude: ['癶', '丷'] }])
    expect(store('sans', options).fireBaOverlay(['火', '丷'], regions[0])).toBeNull()
  expect(store().fireBaOverlay(['火', '八'], regions[0])).toBeNull()
})

it('numbers editable leaves globally in all four contexts and both operand orders', () => {
  for (const style of styles) for (const overlay of ['⿻火丷', '⿻丷火']) {
    const reverse = overlay === '⿻丷火'
    const pair = reverse ? [0, 0, 1, 1, 1] : [0, 0, 0, 1, 1]
    for (const [seq, expected] of [
      [overlay, pair], [`⿱${overlay}豆`, [...pair, 2]], [`⿱${overlay}目`, [...pair, 2]],
      [`⿰舟⿳火${overlay}虫`, [0, 1, ...pair.map(i => i + 2), 4]],
      [`⿰${overlay}${overlay}`, [...pair, ...pair.map(i => i + 2)]],
    ]) {
      const composer = store(style, { separate: true })
      const parts = composer.compose(seq)
      expect(parts.map(p => p.leaf)).toEqual(expected)
      const toBox = p => { const b = drawnBox(p); return [b[0], b[1], b[2] - b[0], b[3] - b[1]] }
      const pieces = parts.map(p => ({ leaf: p.leaf, box: toBox(p) }))
      const leaves = [...new Set(expected)].map(index => ({ index, box: toBox(parts.find(p => p.leaf === index)) }))
      expect(groupParts(pieces, leaves)).not.toBeNull()
      expect(svgPath(parts)).toBe(svgPath(store(style).compose(seq)))
    }
  }
})
