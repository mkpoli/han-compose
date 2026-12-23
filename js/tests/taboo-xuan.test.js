import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { character, constants } from './fixtures/small-export.js'

const makeData = () => {
  const recs = {
    立: character('立', [[100, 100, 900, 800]]),
    木: character('木', [[100, 100, 900, 800]]),
    玄: character('玄', [[100, 100, 900, 800], [600, 100, 800, 300]]),
    '𤣥': character('𤣥', [[100, 100, 900, 800]]),
    '𥩚': { ...character('𥩚', [[100, 100, 450, 800], [500, 100, 900, 800]]), s: '⿰立𤣥' },
    '⿰立𤣥': { e: '𥩚' },
    '⿰立玄': { e: '𥩚' },
  }
  const hostEntries = [
    { r: 0, h: '𥩚', i: 1, op: '⿰', ok: ['立'], si: [2000], d: 0, v: 1, j: 0, c: { k: [1], b: [500, 100, 900, 800], fr: [100, 100, 900, 800], wh: 1, g: 50 } },
  ]
  return {
    manifest: { style: 'sans', constants },
    rec: key => recs[key] ?? null,
    hosts: (key, place) => key === '𤣥' && place === 'R' ? hostEntries : [],
    places: key => key === '𤣥' ? ['R'] : [],
  }
}

it('never substitutes 𥩚 for ⿰立𤣥 or uses 𥩚 as a host for 𤣥', () => {
  const c = new Composer(makeData(), { fontStyle: 'sans' })

  const taboo = c.compose('⿰立𤣥')
  expect(taboo.map(p => p.origin)).not.toContain('glyph 𥩚')
  expect(taboo.map(p => p.origin)).toEqual(['glyph 立', 'glyph 𤣥'])

  expect(c.hostsOf('𤣥', 'R')).toEqual([])
  const besideWood = c.compose('⿰木𤣥')
  expect(besideWood.map(p => p.origin)).toEqual(['glyph 木', 'glyph 𤣥'])

  // Standalone 𥩚 and dotted ⿰立玄 keep the encoded glyph.
  expect(c.compose('𥩚').map(p => p.origin)).toEqual(['glyph 𥩚'])
  expect(c.compose('⿰立玄').map(p => p.origin)).toEqual(['glyph 𥩚'])
})

it('falls back to ㇯玄丶 when a face has no glyph for 𤣥', () => {
  const recs = {
    玄: character('玄', [[100, 100, 900, 800], [600, 100, 800, 300]]),
    丶: character('丶', [[600, 100, 800, 300]]),
  }
  const c = new Composer({
    manifest: { style: 'woodblock', constants },
    rec: key => recs[key] ?? null,
    hosts: () => [],
    places: () => [],
  }, { fontStyle: 'woodblock' })

  expect(c.missingDescription('𤣥')).toBe('㇯玄丶')
})
