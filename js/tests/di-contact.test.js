import { expect, test } from 'bun:test'
import { designedSources, parseTree } from '../src/compose.js'
import { fitDiContact } from '../src/di-contact.js'
import { fill, groupRings, partOf, placed, pointsBox, union } from '../src/geometry.js'
import records from './fixtures/di-fangsong.json' with { type: 'json' }

const bounds = parts => union(groupRings(parts, 32).map(pointsBox))
const layers = () => Array.from({ length: 4 }, () => {
  const glyph = partOf(records.古)
  return placed(glyph, glyph.box, glyph.box, 0, 'original')
})
const fit = (flag, data = records) => {
  const key = `⿳亠丷⿵[@${flag}]冂古`, parts = layers()
  fitDiContact({ exclude: new Set(), glyphRecord: ch => data[ch] }, key, parts)
  return parts
}
const mask = parts => fill(groupRings(parts, 32), 320, bounds(parts))

test('Zhuque 啇 keeps the same four layers and changes only the tip of 古', () => {
  const ct = fit('ct'), c0 = fit('c0')
  for (const flag of ['ct', 'c0']) {
    expect([...designedSources(parseTree(`⿳亠丷⿵[@${flag}]冂古`, op => op === '⿳' ? 3 : op === '⿵' ? 2 : 0), 'fangsong')]).toContain('滴')
  }
  for (const parts of [ct, c0]) {
    expect(parts.map(p => p.origin)).toEqual(Array(4).fill('cut 滴'))
    bounds(parts).forEach((v, i) => expect(v).toBeCloseTo(bounds(layers())[i], 5))
  }
  expect(ct.slice(0, 3)).toEqual(c0.slice(0, 3))
  expect(ct[3].part.contours[1]).toEqual(c0[3].part.contours[1])
  expect(mask(ct)).toEqual(mask(fit('c:1000')))
  expect(mask(c0)).toEqual(mask(fit('c:0000')))
  // Sample across the full stem in both masters. Ignore the hook below 口.
  const gap = (parts, weight) => {
    for (const p of parts) p.weight = [weight, weight]
    const boundsAtWeight = bounds(parts)
    const [roof, stem] = parts.slice(2).map(p => fill(groupRings([p], 32), 320, boundsAtWeight))
    let least = Infinity
    for (let x = 132; x < 172; x++) {
      const column = Array.from({ length: 160 }, (_, i) => 320 * i + x)
      const top = column.findIndex(i => stem[i])
      if (top >= 0) least = Math.min(least, top - column.findLastIndex(i => roof[i]) - 1)
    }
    return least
  }
  for (const weight of [0, 0.6, 1]) {
    expect(gap(ct, weight)).toBeLessThanOrEqual(0)
    expect(gap(c0, weight)).toBeGreaterThan(2)
  }
})

test('an unverified 滴 or foreign 古 cannot supply Zhuque strokes', () => {
  for (const data of [{ ...records, 滴: records.古 }, { ...records, 古: { ...records.古, f: 1 } }]) {
    expect(fit('c0', data)).toEqual(layers())
  }
  expect(fit('cl')).toEqual(layers())
})
