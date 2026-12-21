import { expect, test } from 'bun:test'
import { parseTree } from '../src/compose.js'
import { compatibilityIdeograph } from '../src/variants.js'

const arity = ch => ({ '⿰': 2, '⿱': 2 })[ch] ?? 0

test('a standardized variation sequence names its compatibility ideograph', () => {
  expect(compatibilityIdeograph('艹\uFE00')).toBe('\uFA5D')
  expect(compatibilityIdeograph('艹\uFE01')).toBe('\uFA5E')
  expect(compatibilityIdeograph('勺\uFE00')).toBe('\uFA77')
  expect(compatibilityIdeograph('勺\uFE01')).toBe('\u{2F828}')
  expect(compatibilityIdeograph('說\uFE01')).toBe('\uF9A1')
  expect(compatibilityIdeograph('說\uFE02')).toBeNull()
  expect(compatibilityIdeograph('勺')).toBeNull()
  expect(compatibilityIdeograph('勺\u{E0100}')).toBeNull()
})

test('a drawing reads the sequence as the compatibility ideograph, the source keeps it', () => {
  expect(parseTree('⿰禾勺\uFE01', arity, true)).toEqual(['⿰', '禾', '\u{2F828}'])
  expect(parseTree('⿰禾勺\uFE01', arity)).toEqual(['⿰', '禾', '勺\uFE01'])
  expect(parseTree('⿰口既\uFE00', arity, true)).toEqual(['⿰', '口', '\uFA42'])
})
