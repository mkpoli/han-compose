import { expect, it } from 'bun:test'
import { componentFix } from '../src/component-fixes.js'
import { designedSources } from '../src/compose.js'
import { groupRings, partOf, placed, pointsBox, union } from '../src/geometry.js'
import { character } from './fixtures/small-export.js'
// Woodblock (Nôm Na Tống 5.20, MIT License) 沝 outline for left-column 水.
import woodblockZhui from './fixtures/woodblock-zhui.json' with { type: 'json' }

it('draws the full 水 of R+02BE in place of a three-dot host cut', () => {
  const dots = partOf(character('氵', [[0, 0, 40, 80], [30, 160, 70, 200], [60, 270, 100, 310]]).G)
  const water = partOf(character('水', [[120, 0, 150, 310], [0, 80, 100, 130], [200, 80, 260, 135]]).G)
  const left = placed(dots, dots.box, [0, 0, 360, 810], 1, 'learned 沼')
  const right = placed(water, water.box, [400, 25, 915, 840], 1, 'learned 絎')
  const original = [left, right]
  const composer = { fontStyle: 'fangsong', glyph: () => water, ink: () => 1, excluded: () => false }
  const result = componentFix('⿰水行', original, composer)
  expect(result[0].part).toBe(water)
  expect(result[1].part).toBe(right.part)
  const bounds = parts => union(groupRings(parts, 24).map(pointsBox))
  expect(bounds(result)).toEqual(bounds(original))
  expect(componentFix('⿰氵行', original, composer)).toBe(original)
  expect(componentFix('⿰水行', original, { ...composer, excluded: ch => ch === '水' })).toBe(original)
})

it('uses native left-column 水 from Woodblock 沝 in place of learned 泊', () => {
  expect([...designedSources(['⿰', '水', '行'], 'woodblock')]).toContain('沝')
  const dots = partOf(character('氵', [[0, 0, 40, 80], [30, 160, 70, 200], [60, 270, 100, 310]]).G)
  const water = partOf(character('水', [[120, 0, 150, 310], [0, 80, 100, 130], [200, 80, 260, 135]]).G)
  const left = placed(dots, dots.box, [0, 0, 360, 810], 1, 'learned 泊')
  const right = placed(water, water.box, [400, 25, 915, 840], 1, 'learned 桁')
  const original = [left, right]
  const inkAsked = []
  const composer = {
    fontStyle: 'woodblock',
    glyph: () => water,
    glyphRecord: ch => ch === '沝' ? woodblockZhui : null,
    ink: ch => { inkAsked.push(ch); return 1 },
    excluded: () => false,
  }
  const result = componentFix('⿰水行', original, composer)
  expect(result[0].origin).toBe('水 from 沝')
  expect(result[0].part.contours).toHaveLength(2)
  expect(result[0].part.box[2]).toBeLessThan(540)
  expect(inkAsked).toEqual(['沝'])
  expect(result[1].part).toBe(right.part)
  const fallback = componentFix('⿰水行', original, { ...composer, excluded: ch => ch === '沝' })
  expect(fallback[0].origin).toBe('glyph 水')
  expect(fallback[0].part).toBe(water)
  const wrongHash = componentFix('⿰水行', original, { ...composer, glyphRecord: () => ({ ...woodblockZhui, p: [] }) })
  expect(wrongHash[0].origin).toBe('glyph 水')
  const nonWoodblock = componentFix('⿰水行', original, { ...composer, fontStyle: 'sans' })
  expect(nonWoodblock[0].origin).toBe('glyph 水')
  expect(componentFix('⿰水行', original, { ...composer, excluded: ch => ch === '水' })).toBe(original)
})
