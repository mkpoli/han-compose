import { expect, test } from 'bun:test'
import { createVariationRegistry } from '../src/variation-registry.js'
import { twentyFamily } from '../src/twenty-catalogue.js'
import { selectTwenty, twentyCharacters, twentyDecomposition, twentyOccurrences } from '../src/twenty-occurrences.js'
import { selectSui, suiOccurrences } from '../src/sui-occurrences.js'
import { Composer, designedSources } from '../src/compose.js'
import { groupRings, pointsBox, raster, union } from '../src/geometry.js'
import { constants } from './fixtures/small-export.js'
// The six format 7 exports, restricted to b, p, v and w of these native glyphs.
import records from './fixtures/twenty-hosts.json' with { type: 'json' }

const hosts = {
  遮: '⿺辶⿸⿸广廿灬', 庶: '⿸⿸广廿灬', 度: '⿸⿸广廿又', 革: '⿱廿⿻中一', 漢: '⿰氵⿱廿⿻人𠮡',
}

test('UCV 303 has two literal spellings and opens only the selected branch', () => {
  const registry = createVariationRegistry([twentyFamily])
  expect(registry.select('廿', [], 'VR/5EFF', 'long')).toBe('龷')
  expect(twentyDecomposition('𲟁')).toMatchObject({ ids: '⿸广廿', regions: 'S' })
  const ids = '⿰遮鞄'
  const sites = twentyOccurrences(ids)
  expect(sites.map(s => s.path)).toEqual([[0, 1, 0, 1], [1, 0, 0]])
  expect(selectTwenty(ids, sites[1].path, 'long')).toBe('⿰遮⿰⿱龷⿻中一包')
  expect(selectTwenty(ids, sites[0].path, 'short')).toBe('⿰⿺辶⿸⿸广廿灬鞄')
  expect(selectTwenty(ids, sites[0].path, null)).toBe(ids)
  expect(twentyOccurrences('㇯革廿')).toEqual([])
  expect(twentyOccurrences('⿰革󠄁龷')).toEqual([{ path: [1], text: '龷', form: 'long' }])
  expect(() => selectTwenty(ids, [], 'short')).toThrow(RangeError)
  expect(() => selectTwenty('廿', [], 'other')).toThrow(RangeError)
})

test('every indexed site accepts both forms independently', () => {
  expect(twentyCharacters.length).toBeGreaterThan(2600)
  for (const c of twentyCharacters) {
    const sites = twentyOccurrences(c)
    expect(sites.length).toBeGreaterThan(0)
    for (const [i, site] of sites.entries()) {
      for (const form of ['廿', '龷']) {
        const changed = selectTwenty(c, site.path, form)
        expect(twentyOccurrences(changed)).toEqual(sites.map((s, j) => j === i
          ? { ...s, text: form, form: form === '廿' ? 'short' : 'long' } : s))
      }
    }
  }
})

test('regional paths preserve a separate 攵 or 夂 choice in either order', () => {
  for (const host of '𧽾𣀱𪐒') {
    const [a] = twentyOccurrences(host), [b] = suiOccurrences(host)
    expect(suiOccurrences(selectTwenty(host, a.path, 'long'))).toHaveLength(1)
    expect(twentyOccurrences(selectSui(host, b.path, 'wen'))).toHaveLength(1)
  }
})

const box = parts => union(groupRings([...parts], 24).map(r => pointsBox(r)))
for (const [fontStyle, glyphs] of Object.entries(records)) {
  const make = (separate = false) => new Composer({
    manifest: { constants, spelled: [] }, layout: null, rec: key => glyphs[key] ?? null,
    hosts: () => [], places: () => [],
  }, { fontStyle, separate })

  test(fontStyle + ' measures a selected host like its original sibling', () => {
    const sibling = make().compose('⿰庶庶').at(-1).target
    for (const form of ['廿', '龷']) {
      expect(make().compose('⿰⿸⿸广' + form + '灬庶').at(-1).target).toEqual(sibling)
    }
  })

  test(fontStyle + ' preserves native bounds and editable operands for both bars', () => {
    for (const [host, ids] of Object.entries(hosts)) {
      const [site] = twentyOccurrences(host)
      const native = box(make().compose(host))
      const strokes = []
      for (const form of ['廿', '龷']) {
        const text = selectTwenty(host, site.path, form)
        expect(text).toBe(ids.replace('廿', form))
        expect([...designedSources(make().parse(text), fontStyle)]).toContain(host)
        const result = make().compose(text)
        expect(box(result)).toEqual(native)
        const parts = make(true).compose(text)
        const count = [...text].filter(c => !'⿰⿱⿸⿺⿻'.includes(c)).length
        expect(parts).toHaveLength(count)
        expect(parts.map(p => p.leaf)).toEqual(Array.from({ length: count }, (_, i) => i))
        expect(parts.every(p => p.target.every(Number.isFinite))).toBe(true)
        const split = raster(parts, 192), whole = raster(result, 192)
        expect(split.reduce((n, v, i) => n + Math.abs(v - whole[i]), 0)).toBeLessThan(30)
        if (host === '革') expect(box([parts[1]])[1]).toBeLessThan(box([parts[2]])[1])
        if (host === '漢') expect(box([parts[0]])[2]).toBeLessThan(430)
        if (host === '遮') expect(box([parts[3]])[1]).toBeLessThan(180)
        strokes.push(raster(result, 256).reduce((a, b) => a + b, 0))
      }
      expect(strokes[1]).toBeGreaterThan(strokes[0] + 30)
    }
  })
}
