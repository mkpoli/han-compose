import { expect, test } from 'bun:test'
import { assimilationEquivalents, assimilationFamilies, assimilationFamiliesFor, assimilationOptions } from '../src/assimilation-forms.js'
import { characterScript, partScript } from '../src/scripts.js'
import { createVariationRegistry } from '../src/variation-registry.js'

test('assimilation families validate in createVariationRegistry and select across scripts', () => {
  const registry = createVariationRegistry(assimilationFamilies)
  expect(registry.families.length).toBe(assimilationFamilies.length)

  expect(registry.select('⿵門T', [1], 'assimilation/T', '丅')).toBe('⿵門丅')
  expect(registry.select('⿵門T', [1], 'assimilation/T', '丁')).toBe('⿵門丁')
  expect(registry.select('⿵門ㄒ', [1], 'assimilation/T', '丅')).toBe('⿵門丅')
  expect(registry.select('⿰3他', [0], 'assimilation/3', '了')).toBe('⿰了他')
  expect(registry.select('⿰彳ヱ', [1], 'assimilation/ヱ', '卫')).toBe('⿰彳卫')
  expect(registry.select('⿰亻云', [0], 'assimilation/亻', 'イ')).toBe('⿰イ云')
  expect(registry.select('⿰ト云', [0], 'assimilation/ト', '卜')).toBe('⿰卜云')
  expect(registry.select('⿴囗O', [1], 'assimilation/〇', '〇')).toBe('⿴囗〇')
  expect(registry.select('⿰ノ木', [0], 'assimilation/丿', '丿')).toBe('⿰丿木')
  expect(registry.select('⿱マ口', [0], 'assimilation/龴', '龴')).toBe('⿱龴口')
  expect(registry.select('⿰木ㄎ', [1], 'assimilation/丂', '丂')).toBe('⿰木丂')
  expect(registry.select('⿰氵ㄚ', [1], 'assimilation/丫', '丫')).toBe('⿰氵丫')
  expect(registry.select('⿰氵ㄑ', [1], 'assimilation/𡿨', '𡿨')).toBe('⿰氵𡿨')
})

test('assimilation lookup and search equivalents are symmetric without including self', () => {
  expect(assimilationFamiliesFor('T').map(f => f.id)).toEqual(['assimilation/T'])
  expect(assimilationFamiliesFor('丅').map(f => f.id)).toEqual(['assimilation/T'])
  expect(assimilationEquivalents('T')).toEqual(['丅', '丁', 'ㄒ'])
  expect(assimilationEquivalents('丅')).toEqual(['T', '丁', 'ㄒ'])
  expect(assimilationEquivalents('ㄒ')).toEqual(['T', '丅', '丁'])
  expect(assimilationEquivalents('ヱ')).toEqual(['卫'])
  expect(assimilationEquivalents('卫')).toEqual(['ヱ'])
  expect(assimilationEquivalents('亻')).toEqual(['イ'])
  expect(assimilationEquivalents('ト')).toEqual(['卜'])
  expect(assimilationEquivalents('卜')).toEqual(['ト'])
  expect(assimilationEquivalents('丨')).toEqual(['ㅣ', '\u1175', '〡'])
  expect(assimilationEquivalents('O')).toEqual(['〇', 'o', '0', 'ㅇ', '\u110B', '\u11BC'])
  expect(assimilationEquivalents('ノ')).toEqual(['丿'])
  expect(assimilationEquivalents('マ')).toEqual(['龴'])
  expect(assimilationEquivalents('カ')).toEqual(['力'])
  expect(assimilationEquivalents('力')).toEqual(['カ'])
  expect(assimilationEquivalents('ナ')).toEqual(['𠂇'])
  expect(assimilationEquivalents('𠂇')).toEqual(['ナ'])
  expect(assimilationEquivalents('ロ')).toEqual(['口', 'ㅁ', '\u1106', '\u11B7'])
  expect(assimilationEquivalents('ㄱ')).toEqual(['𠃍', '\u1100', '\u11A8'])
  expect(assimilationEquivalents('ㄷ')).toEqual(['匚', 'ㄈ', '\u1103', '\u11AE'])
  expect(assimilationEquivalents('ㅅ')).toEqual(['人', '\u1109', '\u11BA'])
  expect(assimilationEquivalents('ㅡ')).toEqual(['一', 'ㄧ', '\u1173'])
  expect(assimilationEquivalents('\u1196')).toEqual(['二', 'ニ'])
  expect(assimilationEquivalents('ㄦ')).toEqual(['儿'])
  expect(assimilationEquivalents('ㄅ')).toEqual(['勹'])
  expect(assimilationEquivalents('ㄆ')).toEqual(['攵'])
  expect(assimilationEquivalents('ㄇ')).toEqual(['冂'])
  expect(assimilationEquivalents('ㄡ')).toEqual(['又', 'ヌ'])
  expect(assimilationEquivalents('ㄙ')).toEqual(['厶', 'ム'])
  expect(assimilationEquivalents('ㄎ')).toEqual(['丂'])
  expect(assimilationEquivalents('ㄚ')).toEqual(['丫', 'Y'])
  expect(assimilationEquivalents('ㄨ')).toEqual(['㐅', '〤', '乂', 'メ', 'X'])
  expect(assimilationEquivalents('ㆤ')).toEqual(['乜', 'セ'])
  expect(assimilationEquivalents('ㄝ')).toEqual(['𠃒', 'せ'])
  expect(assimilationEquivalents('ㄑ')).toEqual(['𡿨', 'く'])
  expect(assimilationEquivalents('ㄌ')).toEqual(['𲏆'])
  expect(assimilationEquivalents('木')).toEqual([])

  // Every subject appears in exactly one assimilation family.
  const seen = new Set()
  for (const family of assimilationFamilies) {
    for (const subject of family.subjects) {
      expect(seen.has(subject)).toBe(false)
      seen.add(subject)
    }
  }
})

test('crossed shapes are searched as one family and kept apart by strand', () => {
  const [family] = assimilationFamiliesFor('X')
  expect(family.id).toBe('assimilation/㐅')
  expect(family.subjects).toEqual(['㐅', 'ㄨ', '〤', '乂', 'メ', 'X'])
  for (const text of family.subjects) expect(assimilationFamiliesFor(text)).toEqual([family])
  expect(family.forms.map(form => form.strand)).toEqual(['㐅', '㐅', '㐅', '乂', '乂', 'X'])

  // ⿰X也, ⿰メ也 and ⿰乂也 all find ⿰㐅也.
  expect(assimilationEquivalents('X')).toEqual(['㐅', 'ㄨ', '〤', '乂', 'メ'])
  expect(assimilationEquivalents('メ')).toEqual(['㐅', 'ㄨ', '〤', '乂', 'X'])

  expect(assimilationOptions('X')).toEqual(['㐅', 'ㄨ', '〤', '乂', 'メ'])
  expect(assimilationOptions('㐅')).toEqual(['乂', 'メ', 'X'])
  expect(assimilationOptions('乂')).toEqual(['㐅', 'ㄨ', '〤', 'X'])
  expect(assimilationOptions('ㄨ')).toEqual(['乂', 'メ', 'X'])
  expect(assimilationOptions('T')).toEqual([])
  expect(assimilationOptions('木')).toEqual([])

  const registry = createVariationRegistry(assimilationFamilies)
  expect(registry.select('⿰X也', [0], 'assimilation/㐅', '㐅')).toBe('⿰㐅也')
  expect(registry.select('⿰㐅也', [0], 'assimilation/㐅', 'X')).toBe('⿰X也')
})

test('Suzhou numerals pair with the one Han component each looks like', () => {
  const pairs = { '〡': '丨', '〣': '川', '〤': '㐅', '〦': '亠', '〸': '十', '〹': '卄', '〺': '卅' }
  for (const [numeral, han] of Object.entries(pairs)) {
    expect(assimilationEquivalents(numeral)).toContain(han)
    expect(assimilationEquivalents(han)).toContain(numeral)
    const form = assimilationFamiliesFor(numeral)[0].forms.find(f => f.text === numeral)
    expect(form?.traits.script).toBe('suzhou')
    // Attested where Unicode itself maps the numeral to the ideograph.
    expect(form?.tier).toBe(numeral.normalize('NFKC') === han ? 'attested' : 'editorial')
  }
  for (const numeral of '〢〥〧〨〩') expect(assimilationEquivalents(numeral)).toEqual([])
})

test('partScript treats custom components as han and normalizes kana', () => {
  expect(characterScript('ヱ')).toBe('kana')
  expect(characterScript('あ')).toBe('kana')
  expect(partScript('{53}')).toBe('han')
  expect(partScript('⿰{53}木')).toBe('han')
  expect(partScript('⿰彳ヱ')).toBe('mixed')
  expect(partScript('⿰イヱ')).toBe('kana')
})
