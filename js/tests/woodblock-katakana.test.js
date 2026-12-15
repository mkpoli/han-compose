import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { dataUrls } from '../src/index.js'
import { hasWoodblockKatakana, woodblockKatakanaSource } from '../src/woodblock-katakana.js'
import { sourceFor, traitKey, traitsOf } from '../src/source.js'

describe('Woodblock paired Serif Katakana (Noto Serif CJK JP)', () => {
  it('matches Katakana, Katakana Phonetic Extensions, and Halfwidth Katakana only', () => {
    expect(hasWoodblockKatakana('ア')).toBe(true)
    expect(hasWoodblockKatakana('ソ')).toBe(true)
    expect(hasWoodblockKatakana('⿰木ト')).toBe(true)
    expect(hasWoodblockKatakana('ㇰ')).toBe(true)
    expect(hasWoodblockKatakana('ｶ')).toBe(true)
    expect(hasWoodblockKatakana('あ')).toBe(false)
    expect(hasWoodblockKatakana('⿰木口')).toBe(false)
    expect(hasWoodblockKatakana('⿸广K')).toBe(false)
  })

  it('scopes traitKey to woodblock without perturbing other styles', () => {
    expect(traitsOf('⿰木ト').woodblockKatakana).toBe(true)
    expect(traitsOf('⿰木口').woodblockKatakana).toBe(false)
    for (const style of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
      expect(traitKey(traitsOf('⿰木ト'), style)).toBe(traitKey(traitsOf('⿰木口'), style))
    }
    expect(traitKey(traitsOf('⿰木ト'), 'woodblock')).not.toBe(traitKey(traitsOf('⿰木口'), 'woodblock'))
  })

  it('registers its bundled archive in dataUrls and ships 171 Noto Serif CJK JP outlines', () => {
    expect(dataUrls['sources/woodblock-katakana/outlines.json.gz']).toContain('sources/woodblock-katakana/outlines.json.gz')
    const bundle = JSON.parse(gunzipSync(readFileSync(new URL('../data/sources/woodblock-katakana/outlines.json.gz', import.meta.url))))
    expect(bundle.sources[0].font).toBe('NotoSerifCJKjp-VF-2.003.ttf')
    expect(bundle.sources[0].license).toBe('SIL OFL 1.1')
    expect(bundle.sources[0].face).toBe('woodblock')
    for (const ch of ['゠', 'ア', 'カ', 'ソ', 'ト', 'ド', 'ン', 'ヶ', 'ー', 'ㇰ', 'ㇿ', 'ｦ', 'ｱ', 'ﾟ']) {
      const rec = bundle.records[ch]
      expect(rec).toBeDefined()
      expect(rec.G.v).toBe(1)
      expect(rec.G.p.length).toBeGreaterThan(0)
      expect(rec.G.w).toHaveLength(2)
      expect(rec.f).toHaveLength(71)
    }
    expect(Object.keys(bundle.records)).toHaveLength(171)
  })

  it('overlays Serif Katakana only in woodblock style and degrades gracefully on load failure', async () => {
    const fallbackRec = { G: { v: 1, tag: 'export' } }
    const serifRec = { G: { v: 1, tag: 'serif' } }
    const files = { 'sources/woodblock-katakana/outlines.json.gz': { records: { ト: serifRec, ソ: serifRec } } }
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

    const wb = sourceFor('⿰木ト', { fontStyle: 'woodblock', exported, read })
    await wb.ready()
    expect(wb.store().rec('ト')).toBe(serifRec)
    expect(wb.store().rec('木')).toBe(fallbackRec)
    expect(wb.filesOf(['木', 'ト'])).toEqual(new Set(['木']))
    expect(asked).toContain('sources/woodblock-katakana/outlines.json.gz')

    // Missing bundle falls back to the export rather than failing ready().
    const broken = woodblockKatakanaSource({ load: async () => { throw new Error('404') }, fallback: exported })
    await broken.ready()
    expect(broken.store().rec('ト')).toBe(fallbackRec)

    for (const fontStyle of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
      asked.length = 0
      const other = sourceFor('⿰木ト', { fontStyle, exported, read })
      await other.ready()
      expect(other.store().rec('ト')).toBe(fallbackRec)
      expect(asked).not.toContain('sources/woodblock-katakana/outlines.json.gz')
    }
  })

  it('overlays Serif Katakana in bundled-only woodblock mode', async () => {
    const serifRec = { G: { v: 1, tag: 'serif' } }
    const source = sourceFor('ア', {
      bundled: true,
      fontStyle: 'woodblock',
      read: async path => path === 'sources/woodblock-katakana/outlines.json.gz' ? { records: { ア: serifRec } } : {},
    })
    await source.ready()
    expect(source.store().rec('ア')).toBe(serifRec)
  })
})
