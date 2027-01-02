import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { dataUrls } from '../src/index.js'
import { hasRegularLatin, regularLatinSource } from '../src/regular-latin.js'
import { sourceFor, styleRenditions, traitKey, traitsOf } from '../src/source.js'
import { referenceLayout } from '../src/reference-layout.js'

describe('Regular Kai paired Latin (OFL Fraunces)', () => {
  it('matches Basic Latin and Latin-1 Supplement without matching Han or IDS operators', () => {
    expect(hasRegularLatin('⿸疒R')).toBe(true)
    expect(hasRegularLatin('⿸广K')).toBe(true)
    expect(hasRegularLatin('É')).toBe(true)
    expect(hasRegularLatin('0')).toBe(true)
    expect(hasRegularLatin('⿸疒木')).toBe(false)
    expect(hasRegularLatin('⿰木口')).toBe(false)
  })

  it('triggers traitsOf.regularLatin only for literal Latin leaves, not entities or stroke chains', () => {
    expect(traitsOf('⿸疒R').regularLatin).toBe(true)
    expect(traitsOf('⿸广K').regularLatin).toBe(true)
    expect(traitsOf('R').regularLatin).toBe(true)
    expect(traitsOf('⿰木&CDP-8958;').regularLatin).toBe(false)
    expect(traitsOf('⿰木#(丿𠃊)').regularLatin).toBe(false)
    // Faces without this overlay (including Fangsong and Pen Writing) share a cache key.
    for (const face of ['sans', 'serif', 'woodblock', 'fangsong', 'pen-writing']) {
      expect(traitKey(traitsOf('⿸疒R'), face)).toBe(traitKey(traitsOf('⿸疒木'), face))
    }
    expect(traitKey(traitsOf('⿸疒R'), 'regular')).not.toBe(traitKey(traitsOf('⿸疒木'), 'regular'))
  })

  it('registers its bundled archive in dataUrls and ships 189 Fraunces outlines for regular only', () => {
    expect(dataUrls['sources/regular-latin/outlines.json.gz']).toContain('sources/regular-latin/outlines.json.gz')
    const bundle = JSON.parse(gunzipSync(readFileSync(new URL('../data/sources/regular-latin/outlines.json.gz', import.meta.url))))
    expect(bundle.sources[0].font).toBe('Fraunces[SOFT,WONK,opsz,wght].ttf')
    expect(bundle.sources[0].license).toBe('SIL OFL 1.1')
    expect(bundle.sources[0].axes).toEqual({ opsz: 24, SOFT: 100, wght: 215 })
    expect(bundle.sources[0].optical_scale).toBe(0.94)
    expect(bundle.sources[0].faces).toEqual(['regular'])
    for (const ch of ['A', 'K', 'R', 'Z', 'a', 'g', 'k', 'r', '0', '9', 'É']) {
      const rec = bundle.records[ch]
      expect(rec).toBeDefined()
      expect(rec.G.v).toBe(1)
      expect(rec.G.p.length).toBeGreaterThan(0)
      expect(rec.G.w).toHaveLength(2)
      expect(rec.f).toHaveLength(71)
    }
    expect(Object.keys(bundle.records)).toHaveLength(189)
  })

  it('pairs Fraunces only with Regular Kai and leaves Fangsong, Pen Writing, and others native', async () => {
    const fallbackRec = { G: { v: 1, tag: 'export' } }
    const frauncesRec = { G: { v: 1, tag: 'fraunces' } }
    const files = { 'sources/regular-latin/outlines.json.gz': { records: { R: frauncesRec, K: frauncesRec } } }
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

    expect(styleRenditions('⿰龺K', 'regular')).toEqual(['matched', 'native'])
    const matched = sourceFor('⿰龺K', { fontStyle: 'regular', exported, read })
    await matched.ready()
    expect(matched.store().rec('K')).toBe(frauncesRec)
    expect(matched.store().rec('龺')).toBe(fallbackRec)
    expect(matched.filesOf(['龺', 'K'])).toEqual(new Set(['龺']))
    asked.length = 0
    const native = sourceFor('⿰龺K', { fontStyle: 'regular', exported, read, rendition: 'native' })
    await native.ready()
    expect(native.store().rec('K')).toBe(fallbackRec)
    expect(asked).toEqual([])

    // Missing bundle falls back to the export rather than failing ready().
    const broken = regularLatinSource({ load: async () => { throw new Error('404') }, fallback: exported })
    await broken.ready()
    expect(broken.store().rec('R')).toBe(fallbackRec)

    for (const fontStyle of ['sans', 'serif', 'woodblock', 'fangsong', 'pen-writing']) {
      asked.length = 0
      expect(styleRenditions('⿰龺K', fontStyle)).toEqual([])
      const other = sourceFor('⿸疒R', { fontStyle, exported, read })
      await other.ready()
      expect(other.store().rec('R')).toBe(fallbackRec)
      expect(asked).not.toContain('sources/regular-latin/outlines.json.gz')
    }
  })

  it('overlays Fraunces in bundled-only regular mode', async () => {
    const frauncesRec = { G: { v: 1, tag: 'fraunces' } }
    const source = sourceFor('R', {
      bundled: true,
      fontStyle: 'regular',
      read: async path => path === 'sources/regular-latin/outlines.json.gz' ? { records: { R: frauncesRec } } : {},
    })
    await source.ready()
    expect(source.store().rec('R')).toBe(frauncesRec)
  })

  it('provides shelter clearances for ⿸疒R and ⿸广K across all five faces', () => {
    for (const style of ['sans', 'serif', 'fangsong', 'regular', 'pen-writing']) {
      const r = referenceLayout(['⿸', '疒', 'R'], style)
      const k = referenceLayout(['⿸', '广', 'K'], style)
      expect(r).not.toBeNull()
      expect(k).not.toBeNull()
      expect(r.cells[0][1][3] - r.cells[0][1][1]).toBeGreaterThan(900)
      expect(k.cells[0][1][3] - k.cells[0][1][1]).toBeGreaterThan(900)
      expect(r.cells[1][1][0]).toBeGreaterThan(r.cells[0][1][0] + 300)
      expect(k.cells[1][1][0]).toBeGreaterThan(k.cells[0][1][0] + 250)
      expect(r.cells[1][1][3]).toBeLessThan(r.cells[0][1][3] - 320)
      expect(k.cells[1][1][3]).toBeLessThan(k.cells[0][1][3] - 320)
    }
  })
})
