import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { compose } from '../src/loader.js'
import { UNICODE_COVERAGE, unicodeSource, hasUnicodeGlyph, mayHaveVariationGlyph } from '../src/unicode.js'
import { onlyBundled } from '../src/local.js'
import { hasJurchen } from '../src/jurchen.js'
import metadata from '../data/unicode/outlines.json'

const data = name => JSON.parse(gunzipSync(readFileSync(new URL(`../data/unicode/outlines/${name.slice(8)}.json.gz`, import.meta.url))))
const source = () => unicodeSource({ load: async name => data(name) })

describe('Unicode fallback outlines', () => {
  it('draws CJK marks, Greek, Cyrillic, other scripts and symbols as real paths', async () => {
    for (const text of ['⿰〇〆', '⿱々〻', '⿰〡〢', '⿰ӂꙮ', '⿰άΩ', '⿰אش', '⿰अก', '⿰∞☯', '⿰𐐀𓀀']) {
      const drawn = await compose(source(), text, { separate: true })
      expect(drawn.parts).toHaveLength(2)
      expect(drawn.parts.every(part => part.d.length > 20 && part.box.every(Number.isFinite))).toBe(true)
      expect(drawn.d).not.toMatch(/NaN|Infinity/)
      expect(drawn.origins).toEqual([...text].slice(1).map(c => `glyph ${c}`))
    }
  })
  it('composes subtractions, nested operators and empty slots with fallback paths', async () => {
    const local = source()
    const whole = await compose(local, '㇯〇〆', { separate: true })
    expect([whole.cut, whole.subtractions.map(at => at.how)]).toEqual(['', ['cut']])
    // The slot still to fill stays open.
    const open = await compose(local, '㇯〇⬚', { separate: true })
    expect([open.slots.length, open.subtractions]).toEqual([1, undefined])
    const draft = await compose(local, '⿰〇⿱ӂ⬚', { separate: true })
    expect(draft.parts).toHaveLength(2)
    expect(draft.slots).toHaveLength(1)
    expect(onlyBundled('⿰〇ӂ', false, true)).toBe(true)
    expect(onlyBundled('⿰〇ӂ')).toBe(false)
  })
  it('does not invent private-use glyphs or silently discard variation selectors', async () => {
    for (const key of ['\uE000', '〇\u{E0100}', '〇木', '⬚', '⿰']) expect(hasUnicodeGlyph(key)).toBe(false)
    const pua = await compose(source(), '\uE000')
    expect(pua.d).toBe('')
    expect(pua.pua).toHaveLength(1)
    expect(pua.pua[0]).toMatchObject({ text: '\uE000', codePoint: 'U+E000' })
    await expect(compose(source(), '〇\u{E0100}')).rejects.toThrow('No glyph')
  })
  it('loads every required shard together, deduplicates reads and retries failures', async () => {
    const calls = []
    let fail = true
    const local = unicodeSource({ load: async name => { calls.push(name); if (fail) { fail = false; throw new Error('offline') } return data(name) } })
    await local.ready()
    const names = local.filesOf(['〇', '〆'])
    expect(names.size).toBe(1)
    await expect(local.load(names)).rejects.toThrow('offline')
    await Promise.all([local.load(names), local.load(names)])
    expect(calls).toHaveLength(2)
    expect(local.store().rec('〇').G.p.length).toBeGreaterThan(0)
  })
  it('preserves the selected export glyph and its metadata without loading a fallback', async () => {
    const native = { k: '〇', G: { native: true }, P: ['L'], s: '⿰口口' }
    const remote = source()
    await remote.ready()
    remote.store = () => ({ missing: new Set(), rec: () => native, hosts: () => ['host'], places: () => ['L'] })
    const selected = unicodeSource({ fallback: remote, load: async () => { throw new Error('unnecessary fallback') } })
    await selected.ready()
    const store = selected.store()
    expect(store.rec('〇')).toBe(native)
    expect(store.hosts('〇', 'L')).toEqual(['host'])
    expect(store.places('〇')).toEqual(['L'])
    expect(store.missing.size).toBe(0)
  })
  it('adds an outline without losing remote decomposition or host metadata', async () => {
    const remote = source()
    await remote.ready()
    remote.filesOf = () => new Set()
    remote.store = () => ({ missing: new Set(), rec: key => ({ k: key, s: '⿰口口', P: ['L'] }), hosts: () => [], places: () => ['L'] })
    const selected = unicodeSource({ fallback: remote, load: async name => data(name) })
    await selected.ready()
    const first = selected.store()
    for (const c of ['〇','ӂ','א','अ','ก','∞']) first.rec(c)
    expect(first.missing.size).toBeGreaterThan(4)
    await selected.load(first.missing)
    expect(selected.store().rec('〇')).toMatchObject({ s: '⿰口口', P: ['L'], G: { v: 0 } })
  })
  it('ships every advertised outline with reproducible hashes and valid geometry', () => {
    expect(UNICODE_COVERAGE).toEqual(metadata.ranges)
    let count = 0, sequences = 0
    for (const [name, info] of Object.entries(metadata.shards)) {
      const bytes = readFileSync(new URL(`../data/unicode/outlines/${name}.json.gz`, import.meta.url))
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(info.sha256)
      const records = JSON.parse(gunzipSync(bytes))
      expect(Object.keys(records)).toHaveLength(info.count)
      for (const [key, record] of Object.entries(records)) {
        // A shard named v… holds variation sequences, each a character and its selector.
        if (name.startsWith('v')) { expect(mayHaveVariationGlyph(key)).toBe(true); expect(record.k).toBe(key); sequences++ }
        else { expect(hasUnicodeGlyph(key)).toBe(true); count++ }
        expect(record.G.b.every(Number.isFinite)).toBe(true)
        expect(record.G.p.length).toBeGreaterThan(0)
      }
    }
    expect(count).toBe(metadata.count)
    expect(sequences).toBe(metadata.variationSequences)
  })
  it('answers a variation sequence the export lacks from the fallback font, only where asked to', async () => {
    const key = '鄕\u{E0102}', same = '鄕\u{E0101}'
    expect(hasUnicodeGlyph(key)).toBe(false)
    expect(mayHaveVariationGlyph(key)).toBe(true)
    expect(mayHaveVariationGlyph('鄕')).toBe(false)
    expect(mayHaveVariationGlyph('鄕\uFE00')).toBe(false)
    const asked = []
    const load = async name => { asked.push(name); return data(name) }
    const plain = unicodeSource({ load })
    await plain.ready()
    expect(plain.store().rec(key)).toBeNull()
    expect(asked).toEqual([])
    const varied = unicodeSource({ load, variation: true })
    await varied.ready()
    const first = varied.store()
    expect(first.rec(key)).toBeNull()
    expect([...first.missing]).toEqual(['unicode/v091'])
    await varied.load(first.missing)
    expect(varied.store().rec(key)).toMatchObject({ k: key, G: { v: 0 } })
    // The fallback font draws this one with the character's own glyph: the shard has no record.
    expect(varied.store().rec(same)).toBeNull()
    // An export's own record is kept.
    const remote = unicodeSource({ load })
    remote.store = () => ({ missing: new Set(), rec: k => ({ k, G: { v: 1, b: [0, 0, 1, 1], p: [] } }), hosts: () => [], places: () => [] })
    remote.filesOf = () => new Set()
    const over = unicodeSource({ fallback: remote, load, variation: true })
    await over.ready()
    expect(over.store().rec(key).G.v).toBe(1)
  })
  it('leaves the characters to the layer beneath when it answers sequences only', async () => {
    const key = '鄕\u{E0102}', asked = []
    const load = async name => { asked.push(name); return data(name) }
    const inner = unicodeSource({ load })
    const outer = unicodeSource({ fallback: inner, load, variation: 'only' })
    await outer.ready()
    for (let round = 0; round < 3; round++) {
      const store = outer.store()
      store.rec(key); store.rec('〇')
      if (!store.missing.size) break
      await outer.load(store.missing)
    }
    const store = outer.store()
    expect(store.rec(key)).toMatchObject({ k: key, G: { v: 0 } })
    expect(store.rec('〇')).toMatchObject({ G: { v: 0 } })
    expect(store.missing.size).toBe(0)
    expect(asked.sort()).toEqual(['unicode/030', 'unicode/v091'])
  })
})

it('renders the audited Unicode gaps as real outlines', async () => {
  const local = source()
  for (const cp of [0x16FE2, 0x16FE3, 0x16FF0, 0x18B00, 0x1AFF0, 0x1B123,
    0x1C89, 0x1E030, 0x1F600, 0x1FAE0, 0x332C, 0x323B0, 0x1DF00]) {
    const char = String.fromCodePoint(cp)
    expect(hasUnicodeGlyph(char)).toBe(true)
    const drawn = await compose(local, `⿰${char}〇`, { separate: true })
    expect(drawn.origins).toContain(`glyph ${char}`)
    expect(drawn.parts).toHaveLength(2)
    expect(drawn.d).not.toMatch(/NaN|Infinity/)
  }
})

it('does not assign arbitrary Unifont private-use glyphs to users', () => {
  for (const cp of [0xE000, 0xF0000, 0xFE400, 0x100000]) expect(hasUnicodeGlyph(String.fromCodePoint(cp))).toBe(false)
})


it('composes every Egyptian Extended-A character with another component', async () => {
  const local = source()
  for (let cp = 0x13460; cp <= 0x143FA; cp++) {
    const char = String.fromCodePoint(cp)
    expect(hasUnicodeGlyph(char)).toBe(true)
    const drawn = await compose(local, `⿰${char}〇`, { separate: true })
    expect(drawn.origins).toEqual([`glyph ${char}`, 'glyph 〇'])
    expect(drawn.parts).toHaveLength(2)
    expect(drawn.parts.every(part => part.d.length > 20 && part.box.every(Number.isFinite))).toBe(true)
    expect(drawn.d).not.toMatch(/NaN|Infinity/)
  }
}, 30000)

it('draws the formerly excluded CJK fallback glyphs as IDS operands', async () => {
  const local = source()
  for (const [first, last] of metadata.ranges) for (let cp = first; cp <= last; cp++) {
    if (!(cp >= 0x2E80 && cp <= 0x2FDF || cp >= 0x3400 && cp <= 0x9FFF || cp >= 0xF900 && cp <= 0xFAFF || cp >= 0x20000 && cp <= 0x323AF || cp >= 0x1DFD0 && cp <= 0x1DFFF)) continue
    const char = String.fromCodePoint(cp)
    const drawn = await compose(local, `⿰${char}〇`, { separate: true })
    expect(drawn.origins).toEqual([({ '⺾': 'glyph 艹', '⺿': 'Noto Sans CJK: ⺿', '⻀': 'Noto Sans CJK: ⻀', '艹': 'Noto Sans CJK: ⻀', '艹': 'Noto Sans CJK: ⺿' })[char] ?? `glyph ${char}`, 'glyph 〇'])
    expect(drawn.parts.every(part => part.d.length > 20 && part.box.every(Number.isFinite))).toBe(true)
    expect(drawn.d).not.toMatch(/NaN|Infinity/)
  }
}, 30000)

it('leaves Jurchen to its own bundle', () => {
  for (const cp of [0x18E00, 0x18E01, 0x18E02, 0x18E03]) {
    const char = String.fromCodePoint(cp)
    expect(hasUnicodeGlyph(char)).toBe(false)
    expect(hasJurchen(char)).toBe(true)
    expect(onlyBundled(char)).toBe(true)
  }
})

it('prefers vector fonts including Plangothic over GNU Unifont for CJK, hieroglyph and symbol fallbacks', () => {
  const files = metadata.sources.map(s => s.file)
  const unifontIndices = files.flatMap((file, index) => file.startsWith('unifont') ? [index] : [])
  expect(unifontIndices).toHaveLength(2)
  const firstUnifont = Math.min(...unifontIndices)
  for (const vector of ['UniHieroglyphica.ttf', 'PlangothicP1-Regular.ttf', 'PlangothicP2-Regular.ttf', 'Iosevka-Regular.ttf']) {
    const index = files.indexOf(vector)
    expect(index).toBeGreaterThanOrEqual(0)
    expect(index).toBeLessThan(firstUnifont)
  }
  expect(files.indexOf('NotoSansCJKjp-VF-2.004.ttf')).toBeLessThan(files.indexOf('PlangothicP1-Regular.ttf'))
  // 𠉀 (U+20240) and 𬺢 (U+2CEA2) must carry vector outlines from Plangothic rather than 16x16 Unifont staircases.
  const isUnifontGrid = record =>
    record.G.b.every(v => Math.abs(v / 62.5 - Math.round(v / 62.5)) < 1e-3) &&
    record.G.p.every(([ops]) => !ops.includes('Q') && !ops.includes('C'))
  expect(isUnifontGrid(data('unicode/202')['𠉀'])).toBe(false)
  expect(isUnifontGrid(data('unicode/2ce')['𬺢'])).toBe(false)
})

it('does not fetch fallback Unicode outline shards for excluded characters or metadata lookups', async () => {
  const requested = []
  const remote = {
    manifest: { constants: (await import('../src/constants.json', { with: { type: 'json' } })).default, spelled: [] },
    ready: async () => {},
    load: async () => {},
    filesOf: () => new Set(),
    modelFiles: () => [],
    store: () => ({
      manifest: remote.manifest,
      missing: new Set(),
      layout: null,
      identity: () => null,
      rec: key => {
        const glyphs = data('unicode/030')
        if (key === '〇') return glyphs['〇']
        return null
      },
      hosts: () => [],
      places: () => [],
      kin: () => null,
    }),
  }
  const src = unicodeSource({
    fallback: remote,
    load: async name => {
      requested.push(name)
      if (name === 'unicode/32d') throw new Error('unexpected fetch of excluded shard')
      return data(name)
    },
  })
  const drawn = await compose(src, '⿰〇〇', { exclude: ['𲴃'], separate: true })
  expect(drawn.parts).toHaveLength(2)
  expect(requested).not.toContain('unicode/32d')

  // Direct unicodeSource without remote fallback also skips preloading excluded operands and metadata checks.
  const localRequested = []
  const localOnly = unicodeSource({
    load: async name => {
      localRequested.push(name)
      if (name === 'unicode/32d') throw new Error('unexpected preload of excluded shard')
      return data(name)
    },
  })
  await localOnly.ready()
  const localStore = localOnly.store()
  const { Composer } = await import('../src/compose.js')
  const comp = new Composer(localStore, { exclude: ['𲴃'] })
  expect(comp.alternatives('〇', 'L')).toEqual(['〇'])
  expect(comp.sequenceOf('&HC-u3007-full;')).toBeNull()
  expect([...localStore.missing]).toEqual([])
  expect([...localOnly.filesOf(['𲴃', '〇'], ['𲴃'])]).toEqual(['unicode/030'])

  // Bundled wrapper preserves needGlyph=false through to unicodeSource.
  const { bundledSource } = await import('../src/bundled.js')
  const wrapped = bundledSource({ load: async () => ({}), matches: () => false, fallback: localOnly })
  await wrapped.ready()
  const wrappedStore = wrapped.store()
  const wrappedComp = new Composer(wrappedStore, { exclude: ['𲴃'] })
  expect(wrappedComp.sequenceOf('𲴃')).toBe('⿰石惠')
  expect([...wrappedStore.missing]).toEqual([])
})
