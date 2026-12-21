import { describe, expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { compose } from '../src/loader.js'
import { unicodeSource } from '../src/unicode.js'
import { drawingSvg } from '../src/drawing-svg.js'
import { isPua, isPuaCodePoint, puaCodePoint, puaFrame, formatPuaNotice } from '../src/pua.js'
import { mixDrawings } from '../src/mix-drawings.js'
import { onlyBundled } from '../src/local.js'

const data = name => JSON.parse(gunzipSync(readFileSync(new URL(`../data/unicode/outlines/${name.slice(8)}.json.gz`, import.meta.url))))
const source = () => unicodeSource({ load: async name => data(name) })

describe('PUA item detection and framing', () => {
  it('recognizes all three Unicode Private Use Area ranges and rejects non-PUA code points', () => {
    for (const cp of [0xe000, 0xf8ff, 0xf0000, 0xffffd, 0x100000, 0x10fffd]) {
      expect(isPuaCodePoint(cp)).toBe(true)
      expect(isPua(String.fromCodePoint(cp))).toBe(true)
    }
    for (const cp of [0xdfff, 0xf900, 0xeffff, 0xffffe, 0xfffff, 0x10fffe, 0x10ffff, 0x4e00]) {
      expect(isPuaCodePoint(cp)).toBe(false)
      expect(isPua(String.fromCodePoint(cp))).toBe(false)
    }
    expect(isPua('\uE000\uFE00')).toBe(true)
    expect(isPua('\uE000木')).toBe(false)
    expect(puaCodePoint('\uE000')).toBe('U+E000')
    expect(puaCodePoint('\u{F0123}')).toBe('U+F0123')
    expect(puaCodePoint('\u{100000}')).toBe('U+100000')
    expect(puaCodePoint('木')).toBeNull()
  })

  it('formats a concise PUA notice with deduplicated code points', () => {
    expect(formatPuaNotice([])).toBe('')
    expect(formatPuaNotice(null)).toBe('')
    expect(formatPuaNotice([{ text: '\uE000', codePoint: 'U+E000' }])).toBe('PUA: U+E000')
    expect(formatPuaNotice([
      { text: '\uE000', codePoint: 'U+E000' },
      { text: '\u{F0001}', codePoint: 'U+F0001' },
      { text: '\uE000', codePoint: 'U+E000' },
    ])).toBe('PUA: U+E000, U+F0001')
  })

  it('composes unhandled PUA characters as PUA items instead of throwing LookupError', async () => {
    const lone = await compose(source(), '\uE000', { separate: true })
    expect(lone.d).toBe('')
    expect(lone.pua).toHaveLength(1)
    expect(lone.pua[0]).toMatchObject({ text: '\uE000', codePoint: 'U+E000', part: 0 })
    expect(lone.pua[0].box.every(Number.isFinite)).toBe(true)

    const pair = await compose(source(), '⿰〇\uE123', { separate: true })
    expect(pair.d.length).toBeGreaterThan(20)
    expect(pair.pua).toHaveLength(1)
    expect(pair.pua[0]).toMatchObject({ text: '\uE123', codePoint: 'U+E123' })
    expect(pair.pua[0].box[0]).toBeGreaterThan(pair.parts[0].box[0])
    expect(onlyBundled('⿰〇\uE123', false, true)).toBe(true)
    expect(onlyBundled('⿰〇\uE123', false, false)).toBe(false)
  })

  it('still draws a PUA character normally when the source provides a glyph for it', async () => {
    const base = source()
    await base.ready()
    const circle = data('unicode/030')['〇']
    const custom = {
      ...base,
      filesOf: (keys, exclude) => base.filesOf(keys, exclude),
      store() {
        const inner = base.store()
        return {
          ...inner,
          rec(key, needGlyph = true) {
            if (key === '\uE000') return circle
            return inner.rec(key, needGlyph)
          },
        }
      },
    }
    const drawn = await compose(custom, '\uE000')
    expect(drawn.d.length).toBeGreaterThan(20)
    expect(drawn.pua).toBeUndefined()
  })

  it('draws a labelled PUA frame in drawingSvg with sanitized code point and finite geometry', () => {
    const frame = puaFrame([0, 0, 500, 1000], undefined, 'U+E000')
    expect([frame.x, frame.y, frame.width, frame.height, frame.rx, frame.tagSize, frame.codeSize].every(Number.isFinite)).toBe(true)
    expect(frame.codeSize).toBeGreaterThanOrEqual(frame.tagSize)
    const svg = drawingSvg({
      d: 'M10 10L90 10L90 90Z',
      pua: [{ text: '\uE000', codePoint: 'U+E000', box: [0, 0, 1000, 1000], part: 1 }],
    }, { ink: 'currentColor' })
    expect(svg).toContain('class="pua-frame"')
    expect(svg).toContain('data-pua="U+E000"')
    expect(svg).toContain('<title>PUA (U+E000)</title>')
    expect(svg).toContain('>PUA</text>')
    expect(svg).toContain('>U+E000</text>')
    expect(svg).toContain('stroke="currentColor"')

    const narrow = drawingSvg({
      d: '',
      pua: [{ text: '\uE123', codePoint: 'U+E123', box: [500, 0, 260, 900], part: 0 }],
    })
    expect(narrow).toContain('>U+</text>')
    expect(narrow).toContain('>E123</text>')

    const malicious = drawingSvg({
      d: '',
      pua: [{ text: '\uE000', codePoint: '"><script>alert(1)</script>', box: [0, 0, 1000, 1000] }],
    })
    expect(malicious).not.toContain('<script>')
    expect(malicious).toContain('>PUA</text>')
  })

  it('preserves and interpolates PUA item boxes in mixDrawings', () => {
    const a = { d: '', parts: [], pua: [{ text: '\uE000', codePoint: 'U+E000', box: [0, 0, 400, 1000], leaf: 0 }], stroke: [80, 80] }
    const b = { d: '', parts: [], pua: [{ text: '\uE000', codePoint: 'U+E000', box: [200, 0, 600, 1000], leaf: 0 }], stroke: [80, 80] }
    const mixed = mixDrawings([a, b], [0.5, 0.5], 1)
    expect(mixed.pua).toHaveLength(1)
    expect(mixed.pua[0].codePoint).toBe('U+E000')
    expect(mixed.pua[0].box).toEqual([100, 0, 500, 1000])
  })

  it('keeps distinct PUA items separate and remaps part indices when mixing faces', () => {
    const a = {
      d: 'M0 0L10 0L10 10Z',
      parts: [
        { leaf: 0, origin: 'pua \uE000', box: [0, 0, 500, 1000], d: '' },
        { leaf: 1, origin: 'glyph \uE001', box: [500, 0, 500, 1000], d: 'M0 0L10 0L10 10Z' },
      ],
      pua: [{ text: '\uE000', codePoint: 'U+E000', box: [0, 0, 500, 1000], leaf: 0, part: 0 }],
      stroke: [80, 80],
    }
    const b = {
      d: 'M0 0L10 0L10 10Z',
      parts: [
        { leaf: 0, origin: 'glyph \uE000', box: [0, 0, 500, 1000], d: 'M0 0L10 0L10 10Z' },
        { leaf: 1, origin: 'pua \uE001', box: [500, 0, 500, 1000], d: '' },
      ],
      pua: [{ text: '\uE001', codePoint: 'U+E001', box: [500, 0, 500, 1000], leaf: 1, part: 1 }],
      stroke: [80, 80],
    }
    const mixed = mixDrawings([a, b], [0.5, 0.5], 1)
    expect(mixed.pua).toHaveLength(2)
    expect(mixed.pua[0]).toMatchObject({ codePoint: 'U+E000', box: [0, 0, 500, 1000], leaf: 0, part: 0 })
    expect(mixed.pua[1]).toMatchObject({ codePoint: 'U+E001', box: [500, 0, 500, 1000], leaf: 1, part: 1 })
  })

  it('falls back to a PUA frame when a glyphless PUA has an undrawable decomposition', async () => {
    const base = source()
    await base.ready()
    const custom = {
      ...base,
      filesOf: (keys, exclude) => base.filesOf(keys, exclude),
      store() {
        const inner = base.store()
        return {
          ...inner,
          rec(key, needGlyph = true) {
            if (key === '\uE000') return { s: '⿰\u0378\u0379' }
            return inner.rec(key, needGlyph)
          },
        }
      },
    }
    const drawn = await compose(custom, '\uE000')
    expect(drawn.d).toBe('')
    expect(drawn.pua).toHaveLength(1)
    expect(drawn.pua[0]).toMatchObject({ text: '\uE000', codePoint: 'U+E000' })
    expect(drawn.missing).toEqual([])
  })

  it('rejects overflowing box coordinates in drawingSvg without emitting Infinity', () => {
    const svg = drawingSvg({
      d: '',
      pua: [{ text: '\uE000', codePoint: 'U+E000', box: [1e308, 0, 1e308, 1000] }],
    })
    expect(svg).not.toContain('Infinity')
    expect(svg).not.toContain('NaN')
  })
})
