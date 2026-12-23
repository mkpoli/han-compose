import { expect, test } from 'bun:test'
import { designedSources, parseTree } from '../src/compose.js'
import { arity } from '../src/tree.js'
import { createVariationRegistry } from '../src/variation-registry.js'
import { siFamily } from '../src/si-catalogue.js'
import { resolveSiForm, siForms } from '../src/si-forms.js'
import { selectSi, siCharacters, siDecomposition, siOccurrences } from '../src/si-occurrences.js'

test('siForms and siFamily register cleanly in createVariationRegistry', () => {
  expect(siForms.map(f => f.text)).toEqual(['巳', '己', '已', '㔾'])
  expect(resolveSiForm('si')?.text).toBe('巳')
  expect(resolveSiForm('⺒')?.id).toBe('si')
  expect(resolveSiForm('⼰')?.id).toBe('ji')
  expect(resolveSiForm('⺋')?.id).toBe('jie')

  const registry = createVariationRegistry([siFamily])
  for (const ch of ['巳', '己', '已', '㔾', '⺒', '⼰', '⺋']) {
    expect(registry.familiesFor(ch).map(f => f.id)).toEqual(['VR/5DF1'])
  }
  expect(registry.select('巳', [], 'VR/5DF1', 'ji')).toBe('己')
  expect(registry.select('己', [], 'VR/5DF1', 'yi')).toBe('已')
  expect(registry.select('已', [], 'VR/5DF1', 'jie')).toBe('㔾')
  expect(registry.select('㔾', [], 'VR/5DF1', 'si')).toBe('巳')
})

test('bare 巳/己/已/㔾 and radical aliases select all four forms', () => {
  for (const [input, expectedForm] of [['巳', 'si'], ['己', 'ji'], ['已', 'yi'], ['㔾', 'jie'], ['⺒', 'si'], ['⼰', 'ji'], ['⺋', 'jie']]) {
    const sites = siOccurrences(input)
    expect(sites).toEqual([{ path: [], text: input, form: expectedForm }])
    expect(selectSi(input, [], 'si')).toBe('巳')
    expect(selectSi(input, [], 'ji')).toBe('己')
    expect(selectSi(input, [], 'yi')).toBe('已')
    expect(selectSi(input, [], 'jie')).toBe('㔾')
    expect(selectSi(input, [], '巳')).toBe('巳')
    expect(selectSi(input, [], null)).toBe(input)
  }
})

test('卷 and characters containing 卷 expand only ancestors when switching 巳/己/已/㔾', () => {
  expect(siDecomposition('卷')).toMatchObject({ ids: '⿱龹㔾' })
  expect(siOccurrences('卷')).toEqual([{ path: [1], text: '㔾', form: 'jie' }])
  expect(selectSi('卷', [1], 'jie')).toBe('卷')
  expect(selectSi('卷', [1], 'ji')).toBe('⿱龹己')
  expect(selectSi('卷', [1], 'si')).toBe('⿱龹巳')
  expect(selectSi('卷', [1], 'yi')).toBe('⿱龹已')

  expect(siOccurrences('巻')).toEqual([{ path: [1], text: '己', form: 'ji' }])
  expect(selectSi('巻', [1], 'jie')).toBe('⿱龹㔾')

  for (const [host, expectedPrefix] of [
    ['捲', '⿰扌'],
    ['倦', '⿰亻'],
    ['圈', '⿴囗'],
    ['蜷', '⿰虫'],
    ['棬', '⿰木'],
    ['惓', '⿰忄'],
    ['菤', '⿱艹'],
  ]) {
    const sites = siOccurrences(host)
    expect(sites).toEqual([{ path: [1, 1], text: '㔾', form: 'jie' }])
    expect(selectSi(host, [1, 1], 'jie')).toBe(host)
    expect(selectSi(host, [1, 1], 'ji')).toBe(`${expectedPrefix}⿱龹己`)
    expect(selectSi(host, [1, 1], 'si')).toBe(`${expectedPrefix}⿱龹巳`)
    expect(selectSi(host, [1, 1], 'yi')).toBe(`${expectedPrefix}⿱龹已`)
  }
})

test('multiple occurrences in one character (巽, 選) can be changed independently', () => {
  const sites = siOccurrences('巽')
  expect(sites.map(s => s.path)).toEqual([[0, 0], [0, 1]])
  const first = selectSi('巽', [0, 0], 'ji')
  expect(first).toBe('⿱⿰己巳共')
  const second = selectSi(first, [0, 1], 'jie')
  expect(second).toBe('⿱⿰己㔾共')
  expect(siOccurrences(second).map(s => s.form)).toEqual(['ji', 'jie'])

  const xuanSites = siOccurrences('選')
  expect(xuanSites.map(s => s.path)).toEqual([[1, 0, 0], [1, 0, 1]])
  const xuanOne = selectSi('選', [1, 0, 1], 'yi')
  expect(xuanOne).toBe('⿺辶⿱⿰巳已共')
})

test('preserves surrounding tokens, marks, slots and ignores subtractions or invalid drafts', () => {
  expect(selectSi('⿰巷〮包', [0, 1], 'ji')).toBe('⿰⿱共己〮包')
  expect(selectSi('巳́', [], 'yi')).toBe('已́')
  expect(siOccurrences('⿰㇯改己配').map(s => s.path)).toEqual([[1, 1]])
  expect(siOccurrences('⿰\t巳')).toEqual([])
  expect(() => selectSi('卷', [0], 'ji')).toThrow(RangeError)
  expect(() => selectSi('卷', [1], 'not-a-form')).toThrow(RangeError)
})

test('every indexed character discovers at least one site with unique paths', () => {
  expect(siCharacters.length).toBeGreaterThan(3500)
  expect(new Set(siCharacters).size).toBe(siCharacters.length)
  for (const ch of siCharacters) {
    const sites = siOccurrences(ch)
    expect(sites.length).toBeGreaterThan(0)
    expect(new Set(sites.map(s => s.path.join('.'))).size).toBe(sites.length)
  }
})

test('designedSources preloads sibling 巳/己/已/㔾 sequence keys for browser loader', () => {
  const bao = designedSources(parseTree('⿻[l,l,.]勹已', arity))
  expect(bao).toContain('⿻[l,l,.]勹己')
  expect(bao).toContain('⿻[l,l,.]勹巳')

  const xun = designedSources(parseTree('⿱⿰㔾巳共', arity))
  expect(xun).toContain('⿱⿰己己共')
  expect(xun).toContain('⿱⿰巳巳共')
})
