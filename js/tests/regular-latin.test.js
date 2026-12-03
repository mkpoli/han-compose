import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { hasRegularLatin, regularLatinSource } from '../src/regular-latin.js'
import { sourceFor } from '../src/source.js'
import { referenceLayout } from '../src/reference-layout.js'

describe('Regular Kai paired Latin (Yuji Syuku)', () => {
  it('matches Basic Latin and Latin-1 Supplement without matching Han or IDS operators', () => {
    expect(hasRegularLatin('⿸疒R')).toBe(true)
    expect(hasRegularLatin('⿸广K')).toBe(true)
    expect(hasRegularLatin('É')).toBe(true)
    expect(hasRegularLatin('0')).toBe(true)
    expect(hasRegularLatin('⿸疒木')).toBe(false)
    expect(hasRegularLatin('⿰木口')).toBe(false)
  })

  it('ships complete Basic Latin and Latin-1 Supplement outlines with measured stroke widths', () => {
    const bundle = JSON.parse(gunzipSync(readFileSync(new URL('../data/sources/regular-latin/outlines.json.gz', import.meta.url))))
    expect(bundle.sources[0].font).toBe('YujiSyuku-Regular.ttf')
    expect(bundle.sources[0].license).toBe('SIL OFL 1.1')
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

  it('replaces TW-Kai Latin only in regular style and leaves other styles untouched', async () => {
    const fallbackRec = { G: { v: 1, tag: 'export' } }
    const yujiRec = { G: { v: 1, tag: 'yuji' } }
    const files = { 'sources/regular-latin/outlines.json.gz': { records: { R: yujiRec, K: yujiRec } } }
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

    const regular = sourceFor('⿸疒R', { fontStyle: 'regular', exported, read })
    await regular.ready()
    expect(regular.store().rec('R')).toBe(yujiRec)
    expect(regular.store().rec('疒')).toBe(fallbackRec)
    expect(regular.filesOf(['疒', 'R'])).toEqual(new Set(['疒']))
    expect(asked).toContain('sources/regular-latin/outlines.json.gz')

    for (const fontStyle of ['sans', 'serif', 'fangsong', 'pen-writing', 'woodblock']) {
      asked.length = 0
      const other = sourceFor('⿸疒R', { fontStyle, exported, read })
      await other.ready()
      expect(other.store().rec('R')).toBe(fallbackRec)
      expect(asked).not.toContain('sources/regular-latin/outlines.json.gz')
    }
  })

  it('uses regularLatinSource directly over a fallback', async () => {
    const fallbackRec = { G: { v: 1, tag: 'tw-kai' } }
    const yujiRec = { G: { v: 1, tag: 'yuji' } }
    const fallback = { ready: async () => {}, filesOf: keys => new Set(keys), load: async () => {}, store: () => ({ rec: () => fallbackRec }) }
    const source = regularLatinSource({ load: async () => ({ records: { K: yujiRec } }), fallback })
    await source.ready()
    expect(source.store().rec('K')).toBe(yujiRec)
    expect(source.store().rec('广')).toBe(fallbackRec)
  })

  it('keeps full-height shelters and clear openings for ⿸疒R and ⿸广K in regular', () => {
    const r = referenceLayout(['⿸', '疒', 'R'], 'regular')
    const k = referenceLayout(['⿸', '广', 'K'], 'regular')
    expect(r).not.toBeNull()
    expect(k).not.toBeNull()
    // Both shelters span full em height (>900u) and keep Latin capitals inside their openings.
    expect(r.cells[0][1][3] - r.cells[0][1][1]).toBeGreaterThan(900)
    expect(k.cells[0][1][3] - k.cells[0][1][1]).toBeGreaterThan(900)
    expect(r.cells[1][1][0]).toBeGreaterThan(r.cells[0][1][0] + 300)
    expect(k.cells[1][1][0]).toBeGreaterThan(k.cells[0][1][0] + 250)
  })
})
