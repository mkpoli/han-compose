import { expect, test } from 'bun:test'
import fixture from './fixtures/yao-fangsong-jie.json' with { type: 'json' }
import { constants } from './fixtures/small-export.js'
import { Composer } from '../src/compose.js'
import { EM_BOX, fill, partOf, rings } from '../src/geometry.js'
import { alignedYaoGroups, splitYaoHostContours } from '../src/yao-surgical.js'
import { selectYao, yaoOccurrences } from '../src/yao-occurrences.js'

test('separating Zhuque 結 at its fused 幺–士 junction preserves every native ink pixel', () => {
  const native = partOf(fixture.結.G)
  const split = splitYaoHostContours(native, '結', 'fangsong')
  expect(split).not.toBe(native)
  expect(split.contours).toHaveLength(native.contours.length + 1)
  expect(split.box).toEqual(native.box)
  const mask = p => fill(rings(p.contours, p.contours.map(c => c.light), 16), 1024, EM_BOX)
  expect(mask(split)).toEqual(mask(native))
  native.contours.slice(1).forEach((c, i) => expect(split.contours[i + 1]).toBe(c))
  expect(splitYaoHostContours(native, '結', 'fangsong')).toBe(split)
})

test('the fused cut rejects another face, host, or changed source outline', () => {
  const native = partOf(fixture.結.G)
  expect(splitYaoHostContours(native, '結', 'serif')).toBe(native)
  expect(splitYaoHostContours(native, '紅', 'fangsong')).toBe(native)
  const altered = structuredClone(native)
  altered.contours[0].light[0] += 0.25
  expect(splitYaoHostContours(altered, '結', 'fangsong')).toBe(altered)
})

test('the split glyph locates its 幺 for surgical replacement', () => {
  const native = partOf(fixture.結.G)
  const glyph = splitYaoHostContours(native, '結', 'fangsong')
  const nativeYao = partOf(fixture.幺.G)
  const sites = yaoOccurrences('結')
  const groups = alignedYaoGroups(glyph, '結', sites.length, 'fangsong', true, nativeYao)
  expect(groups).toHaveLength(sites.length)
  expect(groups[0].box[2]).toBeLessThan(glyph.box[0] + (glyph.box[2] - glyph.box[0]) * 0.55)
})

test('Fangsong 結 returning flows through the split host and keeps its 士 contour', () => {
  const records = { 幺: fixture.幺, 結: fixture.結 }
  const store = { manifest: { constants, spelled: [] }, rec: key => records[key], hosts: () => [], places: () => [], layout: null }
  const composer = new Composer(store, { fontStyle: 'fangsong' })
  const [site] = yaoOccurrences('結')
  const native = composer.compose('結')
  const returning = composer.compose(selectYao('結', site.path, 'returning'))
  expect(native[0].part.contours).toHaveLength(6)
  expect(returning).toHaveLength(1)
  expect(returning[0].origin).toBe('結 · 幺')
  expect(returning[0].part.contours).toHaveLength(7)
})
