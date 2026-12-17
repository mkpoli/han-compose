import { expect, test } from 'bun:test'
import { assimilationEquivalents, assimilationFamilies, assimilationFamiliesFor } from '../src/assimilation-forms.js'
import { characterScript, partScript } from '../src/scripts.js'
import { createVariationRegistry } from '../src/variation-registry.js'

test('assimilation families validate in createVariationRegistry and select across scripts', () => {
  const registry = createVariationRegistry(assimilationFamilies)
  expect(registry.families.length).toBe(assimilationFamilies.length)

  expect(registry.select('⿵門T', [1], 'assimilation/T', '丅')).toBe('⿵門丅')
  expect(registry.select('⿵門T', [1], 'assimilation/T', '丁')).toBe('⿵門丁')
  expect(registry.select('⿰3他', [0], 'assimilation/3', '了')).toBe('⿰了他')
  expect(registry.select('⿰彳ヱ', [1], 'assimilation/ヱ', '卫')).toBe('⿰彳卫')
  expect(registry.select('⿰彳ヱ', [0], 'assimilation/彳', 'イ')).toBe('⿰イヱ')
  expect(registry.select('⿰丨云', [0], 'assimilation/丨', 'ト')).toBe('⿰ト云')
})

test('assimilation lookup and search equivalents are symmetric without including self', () => {
  expect(assimilationFamiliesFor('T').map(f => f.id)).toEqual(['assimilation/T'])
  expect(assimilationFamiliesFor('丅').map(f => f.id)).toEqual(['assimilation/T'])
  expect(assimilationEquivalents('T')).toEqual(['丅', '丁'])
  expect(assimilationEquivalents('丅')).toEqual(['T', '丁'])
  expect(assimilationEquivalents('ヱ')).toEqual(['卫'])
  expect(assimilationEquivalents('卫')).toEqual(['ヱ'])
  expect(assimilationEquivalents('木')).toEqual([])
})

test('partScript treats custom components as han and normalizes kana', () => {
  expect(characterScript('ヱ')).toBe('kana')
  expect(characterScript('あ')).toBe('kana')
  expect(partScript('{53}')).toBe('han')
  expect(partScript('⿰{53}木')).toBe('han')
  expect(partScript('⿰彳ヱ')).toBe('mixed')
  expect(partScript('⿰イヱ')).toBe('kana')
})
