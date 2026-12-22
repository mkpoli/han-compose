import { expect, it } from 'bun:test'
import exports from '../examples/font-mixer/exports.json' with { type: 'json' }
import { Composer, designedSources } from '../src/compose.js'
import { pointsBox, segments } from '../src/geometry.js'
import { compose } from '../src/loader.js'
import { sourceFor } from '../src/source.js'

const seq = '⿱亠⿻人⿱从丛'
const styles = ['regular', 'serif', 'sans', 'pen-writing', 'woodblock', 'fangsong']
const nativeStyles = new Set(['regular', 'serif', 'sans'])
const sources = new Map()
async function source(fontStyle) {
  if (!sources.has(fontStyle)) {
    const src = sourceFor(seq, { base: exports[fontStyle], fontStyle })
    await src.ready()
    sources.set(fontStyle, src)
  }
  return sources.get(fontStyle)
}

it('preloads the frame and flank donors for literal and encoded #815 forms', () => {
  for (const tree of [
    '𠁊', ['⿻', '夫', '𠈌'], ['⿱', '亠', ['⿻', '人', ['⿱', '从', '丛']]],
  ]) {
    for (const style of styles) {
      const donors = designedSources(tree, style)
      for (const ch of ['𠁊', '夫', '奕', '夾', '大', '一']) expect(donors).toContain(ch)
    }
  }
})

for (const fontStyle of styles) {
  it(`keeps four full flanking people and four editable leaves in ${fontStyle} (#815)`, async () => {
    const src = await source(fontStyle)
    const normal = await compose(src, seq, { fontStyle })
    const separate = await compose(src, seq, { fontStyle, separate: true })
    expect(separate.d).toBe(normal.d)
    expect(separate.d).not.toMatch(/NaN|Infinity/)
    expect(separate.missing).toEqual([])
    expect([...new Set(separate.parts.map(p => p.leaf))]).toEqual([0, 1, 2, 3])
    const frame = separate.parts.filter(p => p.leaf === 1)
    const upper = separate.parts.filter(p => p.leaf === 2)
    const lower = separate.parts.filter(p => p.leaf === 3)
    const isNative = nativeStyles.has(fontStyle)
    expect(frame).toHaveLength(isNative ? 1 : 2)
    expect(upper).toHaveLength(2)
    expect(lower).toHaveLength(3)
    const fx0 = Math.min(...frame.map(p => p.box[0]))
    const fy0 = Math.min(...frame.map(p => p.box[1]))
    const fx1 = Math.max(...frame.map(p => p.box[0] + p.box[2]))
    const fy1 = Math.max(...frame.map(p => p.box[1] + p.box[3]))
    const body = [fx0, fy0, fx1 - fx0, fy1 - fy0]
    const flanks = [...upper, ...lower.slice(0, 2)]
    for (const p of flanks) {
      expect(p.box.every(Number.isFinite)).toBe(true)
      // Each 人 fills its row: a tiny fitted chevron must not pass this check.
      expect(p.box[3] / body[3]).toBeGreaterThan(0.24)
      expect(p.box[2] / body[2]).toBeGreaterThan(0.30)
    }
    for (const row of [upper, lower.slice(0, 2)]) {
      expect(row[0].box[0] + row[0].box[2]).toBeLessThan(row[1].box[0])
      if (fontStyle === 'sans' || fontStyle === 'serif') {
        expect(Math.abs(row[0].box[1] - row[1].box[1])).toBeLessThan(20)
      } else {
        // Calligraphic faces slant upward left-to-right (smaller Y in SVG Y-down on the right).
        expect(row[1].box[1]).toBeLessThan(row[0].box[1])
      }
    }
    const bar = lower[2].box
    expect(bar[2] / body[2]).toBeGreaterThan(0.8)
    // Lower bar sits cleanly in the lower third (~0.35 from bottom, i.e. >0.55 down from top in SVG Y-down).
    expect(bar[1]).toBeGreaterThan(body[1] + body[3] * 0.55)
    expect(bar[1] + bar[3]).toBeLessThan(body[1] + body[3] * 0.85)
  }, 30000)

  it(`keeps the donor's curved leg segments intact in ${fontStyle} (#815)`, async () => {
    const src = await source(fontStyle)
    await compose(src, seq, { fontStyle })
    const composer = new Composer(src.store(), { fontStyle })
    const parts = composer.flankedPeopleOverlay(['人', ['⿱', '从', '丛']], [0, 0, 1000, 1000])
    expect(parts).not.toBeNull()
    const isNative = nativeStyles.has(fontStyle)
    const donorName = isNative ? '𠁊' : '奕'
    const donor = composer.glyph(donorName)
    const stem = parts[0].part
    // A piecewise coordinate remap changes these Bézier controls and produces the pinched legs.
    for (const master of ['light', 'heavy']) {
      const curves = part => part.contours.flatMap(c => segments(c.ops, c[master]))
        .filter(([op]) => op === 'Q' || op === 'C').map(s => JSON.stringify(s))
      const original = new Set(curves(donor))
      const kept = curves(stem)
      expect(kept.length).toBeGreaterThan(3)
      for (const curve of kept) expect(original.has(curve)).toBe(true)
    }
    const [x0, y0, x1, y1] = stem.box
    expect(x1 - x0).toBeGreaterThan(600)
    expect(y1 - y0).toBeGreaterThan(isNative ? 700 : 240)
    for (const contour of stem.contours) expect(pointsBox(contour.light).every(Number.isFinite)).toBe(true)
    // A different font can have the same command counts; section cuts require the known outline.
    const originalRecord = composer.glyphRecord.bind(composer)
    composer.glyphRecord = ch => {
      const record = originalRecord(ch)
      if (ch !== donorName) return record
      return { ...record, p: record.p.map((c, i) => i ? c :
        [c[0], (c[1][0] === 'A' ? 'B' : 'A') + c[1].slice(1), ...c.slice(2)]) }
    }
    expect(composer.flankedPeopleOverlay(['人', ['⿱', '从', '丛']], [0, 0, 1000, 1000])).toBeNull()
  }, 30000)

  it(`draws literal and encoded 𠁊 consistently in ${fontStyle} (#815)`, async () => {
    const src = await source(fontStyle)
    const encoded = await compose(src, '𠁊', { fontStyle })
    const literal = await compose(src, '⿻夫𠈌', { fontStyle })
    expect(literal.d).toBe(encoded.d)
    expect(literal.d).not.toMatch(/NaN|Infinity/)
    if (nativeStyles.has(fontStyle)) {
      // The supported native glyph remains the exact rendering of the encoded form.
      expect(encoded.origins).toEqual(['glyph 𠁊'])
    } else {
      const separate = await compose(src, '⿻夫𠈌', { fontStyle, separate: true })
      expect(separate.d).toBe(literal.d)
      expect([...new Set(separate.parts.map(p => p.leaf))]).toEqual([0, 1])
      expect(separate.parts.filter(p => p.leaf === 1)).toHaveLength(4)
    }
  }, 30000)
}
