import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { dataUrls } from '../src/index.js'
import { hasRegularKatakana, regularKatakanaSource } from '../src/regular-katakana.js'
import { sourceFor, traitKey, traitsOf } from '../src/source.js'

describe('Regular Kai paired Japanese Kyokasho Katakana (Klee One SemiBold)', () => {
  it('matches Katakana, Katakana Phonetic Extensions, and Halfwidth Katakana only', () => {
    expect(hasRegularKatakana('ア')).toBe(true)
    expect(hasRegularKatakana('ヱ')).toBe(true)
    expect(hasRegularKatakana('⿰木ト')).toBe(true)
    expect(hasRegularKatakana('ｶ')).toBe(true)
    expect(hasRegularKatakana('あ')).toBe(false)
    expect(hasRegularKatakana('⿰木口')).toBe(false)
    expect(hasRegularKatakana('⿵門T')).toBe(false)
  })

  it('scopes traitKey to regular without perturbing other styles', () => {
    expect(traitsOf('⿰木ト').regularKatakana).toBe(true)
    expect(traitsOf('⿰木口').regularKatakana).toBe(false)
    for (const style of ['sans', 'serif', 'fangsong', 'pen-writing']) {
      expect(traitKey(traitsOf('⿰木ト'), style)).toBe(traitKey(traitsOf('⿰木口'), style))
    }
    expect(traitKey(traitsOf('⿰木ト'), 'regular')).not.toBe(traitKey(traitsOf('⿰木口'), 'regular'))
  })

  it('registers its bundled archive in dataUrls and ships 153 Klee One SemiBold outlines', () => {
    expect(dataUrls['sources/regular-katakana/outlines.json.gz']).toContain('sources/regular-katakana/outlines.json.gz')
    const bundle = JSON.parse(gunzipSync(readFileSync(new URL('../data/sources/regular-katakana/outlines.json.gz', import.meta.url))))
    expect(bundle.sources[0].font).toBe('KleeOne-SemiBold.ttf')
    expect(bundle.sources[0].license).toBe('SIL OFL 1.1')
    expect(bundle.sources[0].face).toBe('regular')
    for (const ch of ['ア', 'イ', 'カ', 'ソ', 'ト', 'ヱ', 'ン', 'ヶ', 'ー', 'ｦ', 'ｱ']) {
      const rec = bundle.records[ch]
      expect(rec).toBeDefined()
      expect(rec.G.v).toBe(1)
      expect(rec.G.p.length).toBeGreaterThan(0)
      expect(rec.G.w).toHaveLength(2)
      expect(rec.f).toHaveLength(71)
    }
    expect(Object.keys(bundle.records)).toHaveLength(153)
  })

  it('overlays brush Katakana only in regular style (matched rendition) and degrades gracefully on failure', async () => {
    const fallbackRec = { G: { v: 1, tag: 'export' } }
    const brushRec = { G: { v: 1, tag: 'yuji' } }
    const files = { 'sources/regular-katakana/outlines.json.gz': { records: { ト: brushRec, ヱ: brushRec } } }
    const asked = []
    const read = async path => { asked.push(path); return files[path] ?? {} }
    const exported = {
      manifest: { constants: {}, spelled: [] },
      layout: null,
      ready: async () => {},
      modelFiles: () => [],
      load: async () => {},
      filesOf: keys => new Set(keys),
      store: () => ({
        manifest: { constants: {}, spelled: [] },
        missing: new Set(),
        layout: null,
        rec: () => fallbackRec,
        hosts: () => [],
        places: () => [],
        kin: () => null,
      }),
    }

    const reg = sourceFor('⿰木ト', { fontStyle: 'regular', exported, read })
    await reg.ready()
    expect(reg.store().rec('ト')).toBe(brushRec)
    expect(reg.store().rec('木')).toBe(fallbackRec)
    expect(asked).toContain('sources/regular-katakana/outlines.json.gz')

    asked.length = 0
    const nativeReg = sourceFor('⿰木ト', { fontStyle: 'regular', rendition: 'native', exported, read })
    await nativeReg.ready()
    expect(nativeReg.store().rec('ト')).toBe(fallbackRec)
    expect(asked).not.toContain('sources/regular-katakana/outlines.json.gz')

    const broken = regularKatakanaSource({ load: async () => { throw new Error('404') }, fallback: exported })
    await broken.ready()
    expect(broken.store().rec('ト')).toBe(fallbackRec)

    for (const fontStyle of ['sans', 'serif', 'fangsong', 'woodblock', 'pen-writing']) {
      asked.length = 0
      const other = sourceFor('⿰木ト', { fontStyle, exported, read })
      await other.ready()
      expect(asked).not.toContain('sources/regular-katakana/outlines.json.gz')
    }
  })
})
