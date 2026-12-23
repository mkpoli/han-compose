import { expect, test } from 'bun:test'
import { Composer, designedSources, parseTree } from '../src/compose.js'
import { arity } from '../src/tree.js'
import { createVariationRegistry } from '../src/variation-registry.js'
import { suiFamily } from '../src/sui-catalogue.js'
import { resolveSuiForm, suiForms } from '../src/sui-forms.js'
import { selectSui, suiCharacters, suiDecomposition, suiOccurrences } from '../src/sui-occurrences.js'
import { character, constants } from './fixtures/small-export.js'

test('suiForms and suiFamily register cleanly in createVariationRegistry', () => {
  expect(suiForms.map(f => f.text)).toEqual(['夂', '夊', '&VR-5902-02;', '攵', '文', '&VR-5902-06;', '攴'])
  expect(resolveSuiForm('zhi')?.text).toBe('夂')
  expect(resolveSuiForm('sui-hooked')?.text).toBe('&VR-5902-02;')
  expect(resolveSuiForm('wen-hooked')?.text).toBe('&VR-5902-06;')
  expect(resolveSuiForm('⼡')?.id).toBe('zhi')
  expect(resolveSuiForm('⼢')?.id).toBe('sui')
  expect(resolveSuiForm('⺙')?.id).toBe('pu')
  expect(resolveSuiForm('⽂')?.id).toBe('wen')
  expect(resolveSuiForm('⽁')?.id).toBe('pu-full')

  const registry = createVariationRegistry([suiFamily])
  for (const ch of ['夂', '夊', '攵', '文', '攴', '⼡', '⼢', '⺙', '⽂', '⽁']) {
    expect(registry.familiesFor(ch).map(f => f.id)).toEqual(['VR/5902'])
  }
  expect(registry.select('夂', [], 'VR/5902', 'sui')).toBe('夊')
  expect(registry.select('攵', [], 'VR/5902', 'pu-full')).toBe('攴')
  expect(registry.select('文', [], 'VR/5902', 'pu')).toBe('攵')
})

test('bare 夂/夊/攵/文/攴 and radical aliases select all five forms', () => {
  for (const [input, expectedForm] of [
    ['夂', 'zhi'], ['夊', 'sui'], ['攵', 'pu'], ['文', 'wen'], ['攴', 'pu-full'],
    ['⼡', 'zhi'], ['⼢', 'sui'], ['⺙', 'pu'], ['⽂', 'wen'], ['⽁', 'pu-full'],
  ]) {
    expect(suiOccurrences(input)).toEqual([{ path: [], text: input, form: expectedForm }])
    expect(selectSui(input, [], 'zhi')).toBe('夂')
    expect(selectSui(input, [], 'sui')).toBe('夊')
    expect(selectSui(input, [], 'pu')).toBe('攵')
    expect(selectSui(input, [], 'wen')).toBe('文')
    expect(selectSui(input, [], 'pu-full')).toBe('攴')
    expect(selectSui(input, [], null)).toBe(input)
  }
})

test('hosts like 冬, 夏, 政, 教, 敲, 紋, 愛, 復 expand only ancestors when switching forms', () => {
  expect(suiDecomposition('冬')).toMatchObject({ ids: '⿱夂⺀' })
  expect(suiOccurrences('冬')).toEqual([{ path: [0], text: '夂', form: 'zhi' }])
  expect(selectSui('冬', [0], 'zhi')).toBe('冬')
  expect(selectSui('冬', [0], 'sui')).toBe('⿱夊⺀')

  expect(suiOccurrences('政')).toEqual([{ path: [1], text: '攵', form: 'pu' }])
  expect(selectSui('政', [1], 'pu-full')).toBe('⿰正攴')
  expect(selectSui('政', [1], 'wen')).toBe('⿰正文')

  expect(suiOccurrences('敲')).toEqual([{ path: [1], text: '攴', form: 'pu-full' }])
  expect(selectSui('敲', [1], 'pu')).toBe('⿰高攵')

  expect(suiOccurrences('復')).toEqual([{ path: [1, 1], text: '夂', form: 'zhi' }])
  expect(selectSui('復', [1, 1], 'sui')).toBe('⿰彳⿱𭥍夊')

  expect(suiOccurrences('愛')).toEqual([{ path: [2, 1], text: '夂', form: 'zhi' }])
  expect(selectSui('愛', [2, 1], 'sui')).toBe('⿳爫冖⿱心夊')
})

test('preserves surrounding tokens, marks, slots and ignores subtractions or invalid drafts', () => {
  expect(selectSui('⿰政〮冬', [0, 1], 'pu-full')).toBe('⿰⿰正攴〮冬')
  expect(selectSui('夂́', [], 'sui')).toBe('夊́')
  expect(suiOccurrences('⿰㇯改攵政').map(s => s.path)).toEqual([[1, 1]])
  expect(suiOccurrences('⿰\t夂')).toEqual([])
  expect(() => selectSui('冬', [1], 'sui')).toThrow(RangeError)
  expect(() => selectSui('冬', [0], 'not-a-form')).toThrow(RangeError)
})

test('every indexed character discovers at least one site with unique paths', () => {
  expect(suiCharacters.length).toBeGreaterThan(5700)
  expect(new Set(suiCharacters).size).toBe(suiCharacters.length)
  for (const ch of suiCharacters) {
    const sites = suiOccurrences(ch)
    expect(sites.length).toBeGreaterThan(0)
    expect(new Set(sites.map(s => s.path.join('.'))).size).toBe(sites.length)
  }
})

test('designedSources preloads sibling 夂/夊/攵/文/攴 sequence keys for browser loader', () => {
  const dong = designedSources(parseTree('⿱夊⺀', arity))
  expect(dong).toContain('⿱夂⺀')

  const zheng = designedSources(parseTree('⿰正攴', arity))
  expect(zheng).toContain('⿰正攵')
  expect(zheng).toContain('⿰正文')
})

test('the hooked forms draw from 夊 and 文, and not when those are excluded', () => {
  const box = [[100, 0, 900, 800]]
  const records = { 夊: character('夊', box), 文: character('文', box) }
  const composer = (/** @type {string[]} */ exclude = []) => new Composer({
    manifest: { constants, spelled: [], rooms: {} }, layout: null,
    rec: (/** @type {string} */ key) => /** @type {any} */ (records)[key] ?? null, hosts: () => [], places: () => [],
  }, { exclude })
  expect(composer().compose('&VR-5902-02;').map(part => part.origin)).toEqual(['glyph &VR-5902-02;'])
  expect(composer().compose('&VR-5902-06;').map(part => part.origin)).toEqual(['glyph &VR-5902-06;'])
  expect(() => composer(['夊']).compose('&VR-5902-02;')).toThrow()
})
