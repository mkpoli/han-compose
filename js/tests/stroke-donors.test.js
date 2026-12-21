import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { fill, partOf, rings, union } from '../src/geometry.js'
import { createSource } from '../src/loader.js'
import { chainForm } from '../src/stroke-chain.js'
import { nativeStroke, reconstructStroke, strokeDonor } from '../src/stroke-donors.js'
import { character, files, records, shards } from './fixtures/small-export.js'
// Zhuque FangSong 0.212 (SIL OFL 1.1), pinned donor outlines used by the FangSong export.
import glyphs from './fixtures/fangsong-stroke-donor.json' with { type: 'json' }

const styles = ['sans', 'serif', 'regular', 'fangsong', 'pen-writing', 'woodblock']

it('cuts the four arcs from each primary face’s ideographic zero', () => {
  for (const style of styles) {
    const corners = [...'◝◞◟◜'].map(char => {
      expect(strokeDonor(char, style)).toBe('〇')
      const glyph = nativeStroke(char, style)
      expect(glyph.strokeSource).toBe('〇')
      expect(glyph.contours).toHaveLength(2)
      expect(glyph.box[2]).toBeGreaterThan(glyph.box[0])
      expect(glyph.box[3]).toBeGreaterThan(glyph.box[1])
      return glyph.box
    })
    expect(corners[0][0]).toBe(corners[2][2])
    expect(corners[0][1]).toBe(corners[2][3])
    expect(corners[1][0]).toBe(corners[3][2])
    expect(corners[1][3]).toBe(corners[3][1])
  }
})

it('uses a verified FangSong contour for a stroke missing from its cmap', () => {
  const recordOf = char => glyphs[char]
  const donor = partOf(glyphs.刁)
  const lift = nativeStroke('㇀', 'fangsong', recordOf)
  expect(strokeDonor('㇀', 'fangsong')).toBe('刁')
  expect(lift.strokeSource).toBe('刁')
  expect(lift.contours).toEqual([donor.contours[1]])
  expect(nativeStroke('𠃌', 'fangsong', recordOf).contours).toEqual([donor.contours[0]])
  expect(nativeStroke('㇀', 'fangsong', () => null)).toBeNull()
  expect(nativeStroke('㇀', 'fangsong', () => ({ ...glyphs.刁, v: 0 }))).toBeNull()
  expect(nativeStroke('㇀', 'fangsong', () => ({ ...glyphs.刁, p: [...glyphs.刁.p].reverse() }))).toBeNull()
})

it('labels a reconstruction and leaves it unavailable when its constituent is excluded', () => {
  const donor = nativeStroke('◝', 'fangsong')
  const glyphOf = char => char === '㇄' ? donor : null
  const result = reconstructStroke('㇘', 'fangsong', glyphOf)
  expect(result.strokeSource).toBe('reconstructed ㇘ from ㇄')
  expect(result.box).toEqual(donor.box)
  expect(reconstructStroke('㇘', 'fangsong', () => null)).toBeNull()
  expect(reconstructStroke('㇘', 'woodblock', glyphOf).strokeSource).toBe('reconstructed ㇘ from ㇄')
  expect(reconstructStroke('㇘', 'woodblock', () => null)).toBeNull()
  expect(reconstructStroke('㇢', 'woodblock', glyphOf)).toBeNull()
  expect(reconstructStroke('㇘', 'sans', glyphOf)).toBeNull()
})

it('keeps the FangSong 凸 sidewall narrow below its shoulder', () => {
  const glyph = char => nativeStroke(char, 'fangsong', donor => glyphs[donor])
  const { parts } = chainForm('#(-𠃊㇎z)', glyph)
  const frame = union(parts.map(part => part.box))
  const ink = parts.flatMap(part => rings(part.contours, part.contours.map(c => c.light)))
  const row = fill(ink, 100, frame).slice(6500, 6600)
  expect(Array.from(row).lastIndexOf(1)).toBeGreaterThan(85)
  expect(row.slice(45, 85).some(Boolean)).toBe(false)
})

it('uses the attested first bend of FangSong 巛 for 𡿨', () => {
  const glyph = nativeStroke('𡿨', 'fangsong', char => glyphs[char])
  expect(strokeDonor('𡿨', 'fangsong')).toBe('巛')
  expect(glyph.contours).toEqual([partOf(glyphs.巛).contours[1]])
})

it('draws a CJK stroke with the glyph a brush face has for its unified ideograph', async () => {
  const sans = character('㇐', [[100, 300, 900, 700]])
  const entries = { ...records, 一: character('一', [[100, 380, 900, 460]]), '㇐': { ...sans, G: { ...sans.G, v: 0 } } }
  const data = { ...files, ...shards('g', Object.entries(entries)) }
  const source = createSource(async name => data[name] === undefined ? null : new Uint8Array(Buffer.from(data[name])).buffer)
  await source.ready()
  await source.load(source.filesOf(['㇐', '一']))
  const box = fontStyle => new Composer(source.store(), { fontStyle }).glyph('㇐').box
  expect(box('regular')).toEqual([100, 380, 900, 460])
  expect(box('sans')).toEqual([100, 300, 900, 700])
})

it('prefers a face’s own stroke to a fallback outline of the unified ideograph', async () => {
  const fallback = key => { const entry = character(key, [[100, 300, 900, 700]]); return { ...entry, G: { ...entry.G, v: 0 } } }
  const data = { ...files, ...shards('g', Object.entries({ ...records, '㇆': fallback('㇆'), 𠃌: fallback('𠃌'), '㇡': fallback('㇡'), 𠄎: fallback('𠄎') })) }
  const source = createSource(async name => data[name] === undefined ? null : new Uint8Array(Buffer.from(data[name])).buffer)
  await source.ready()
  await source.load(source.filesOf(['㇆', '𠃌', '㇡', '𠄎']))
  const composer = new Composer(source.store(), { fontStyle: 'regular' })
  expect(composer.drawnGlyph('㇆').strokeSource).toBeDefined()
  expect(composer.drawnGlyph('㇆').box).toEqual(composer.glyph('㇆').box)
  // Kai has no whole ㇡ to cut, and its 𠄎 serves better than 一 joined to ㇉.
  for (const part of [composer.drawnGlyph('㇡'), composer.glyph('㇡')]) expect(part.box).toEqual([100, 300, 900, 700])
})

it('lays a stroke out as its unified ideograph until the layout knows the stroke itself', () => {
  const proxy = (learned, excluded = []) => Composer.prototype.strokeProxy.call(
    { rec: key => learned.includes(key) ? { u: { T: {} } } : {}, excluded: key => excluded.includes(key) }, '㇐', 'T')
  expect(proxy(['一'])).toBe('一')
  expect(proxy(['一', '㇐'])).toBeNull()
  expect(proxy(['一'], ['一'])).toBeNull()
})

it('cuts a part from the font’s glyph where the host is drawn as a component form', () => {
  const { G } = character('天', [[0, 700, 900, 780], [0, 0, 900, 500]])
  const piece = Composer.prototype.pieceOf.call({ glyph: () => null, data: { rec: () => ({ G }) } }, { h: '天', k: [0], b: [0, 700, 900, 780] })
  expect(piece.contours).toHaveLength(1)
})

it('draws a stroke bundled under its own name that the export has no record of', async () => {
  const source = createSource(async name => files[name] === undefined ? null : new Uint8Array(Buffer.from(files[name])).buffer)
  await source.ready()
  const drawn = (exclude = []) => new Composer(source.store(), { fontStyle: 'sans', exclude }).drawnGlyph('㇍')
  expect(drawn()?.strokeSource).toBe('㇍')
  expect(drawn()?.contours).toEqual(nativeStroke('㇍', 'sans').contours)
  expect(drawn(['㇍'])).toBeNull()
})
