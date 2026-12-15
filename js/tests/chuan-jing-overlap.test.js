import { describe, expect, it } from 'bun:test'
import { designedSources } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { referenceLayout } from '../src/reference-layout.js'
import { files, records, shards } from './fixtures/small-export.js'
// Noto Sans CJK (sans 井) and Zhuque FangSong 0.212 (fangsong 丨二一), SIL OFL 1.1.
import donors from './fixtures/chuan-jing-donors.json' with { type: 'json' }

// Stem centres and mean stem width as fractions of each face's 川 width, plus the upright
// donor's shaft centre and width as fractions of its bounding box, measured halfway up the glyph.
const FACE_METRICS = {
  sans: { stems: [0.195, 0.564, 0.955], chuanW: 0.088, uprightCx: 0.500, uprightW: 1.000 },
  serif: { stems: [0.205, 0.551, 0.920], chuanW: 0.075, uprightCx: 0.326, uprightW: 0.651 },
  woodblock: { stems: [0.249, 0.593, 0.931], chuanW: 0.073, uprightCx: 0.348, uprightW: 0.697 },
  fangsong: { stems: [0.300, 0.606, 0.932], chuanW: 0.071, uprightCx: 0.563, uprightW: 0.538 },
  regular: { stems: [0.256, 0.576, 0.919], chuanW: 0.084, uprightCx: 0.577, uprightW: 0.431 },
  'pen-writing': { stems: [0.250, 0.598, 0.965], chuanW: 0.068, uprightCx: 0.560, uprightW: 0.864 },
}

const at = (box, f) => box[0] + f * (box[2] - box[0])
const midX = box => (box[0] + box[2]) / 2
const midY = box => (box[1] + box[3]) / 2

const makeSource = (extra = {}) => {
  const glyphs = { ...records, 川: records.口, 井: records.口, ...extra }
  const input = { ...files, ...shards('g', Object.entries(glyphs)) }
  return createSource(async key => input[key] === undefined ? null : Uint8Array.from(Buffer.from(input[key])).buffer)
}

describe('⿻川井 interleaves 川 with two shorter straight 丨 strokes in every face', () => {
  const tree = ['⿻', '川', '井']
  for (const [style, { stems, chuanW, uprightCx, uprightW }] of Object.entries(FACE_METRICS)) {
    it(`centers all five verticals, balances bar overhangs, and matches stem weight in ${style}`, () => {
      const entry = referenceLayout(tree, style)
      expect(entry).not.toBeNull()
      const donor = entry.donors?.井
      expect(donor?.parts).toHaveLength(4)

      const pieceChars = [...new Set(donor.parts.map(p => p.char))]
      expect(designedSources(tree, style)).toEqual(expect.arrayContaining(['川', '井', ...pieceChars]))

      const [[c, chuan], [j, jingFallback]] = entry.cells
      expect([c, j]).toEqual(['川', '井'])
      for (const box of [chuan, jingFallback, donor.box]) {
        expect(box[0]).toBeGreaterThanOrEqual(0)
        expect(box[2]).toBeLessThanOrEqual(1000)
        expect(box[1]).toBeGreaterThanOrEqual(-120)
        expect(box[3]).toBeLessThanOrEqual(880)
      }
      // Overall composed union fills the em box and stays centered at (500, 380).
      const union = [
        Math.min(chuan[0], donor.box[0]),
        Math.min(chuan[1], donor.box[1]),
        Math.max(chuan[2], donor.box[2]),
        Math.max(chuan[3], donor.box[3]),
      ]
      expect(midX(union)).toBe(500)
      expect(midY(union)).toBe(380)

      // Fallback standalone 井 box stays full-height; synthetic donor box is shortened.
      expect(jingFallback[3] - jingFallback[1]).toBeGreaterThan(800)
      expect(donor.box[3] - donor.box[1]).toBeLessThan(650)

      const [v1Part, v2Part, lowerBar, upperBar] = donor.parts
      const chuanStemWidth = chuanW * (chuan[2] - chuan[0])
      // Both uprights must come from a straight vertical contour (井[1] or 丨[0]), never 井[0]'s curved 丿.
      for (const upright of [v1Part, v2Part]) {
        expect(upright.char === '丨' || (upright.char === '井' && upright.indices.every(i => i === 1))).toBe(true)
        // Shorter than 川 on both top and bottom.
        expect(upright.box[1]).toBeGreaterThan(chuan[1] + 150)
        expect(upright.box[3]).toBeLessThan(chuan[3] - 100)
        // Still crosses both horizontal bars.
        expect(upright.box[1]).toBeLessThan(lowerBar.box[1])
        expect(upright.box[3]).toBeGreaterThan(upperBar.box[3])
        // Effective shaft width stays close to 川's rendered stem width (no squashing or fattening).
        const shaftWidth = (upright.box[2] - upright.box[0]) * uprightW
        expect(shaftWidth / chuanStemWidth).toBeGreaterThan(0.82)
        expect(shaftWidth / chuanStemWidth).toBeLessThan(1.08)
      }

      const [c1, c2, c3] = stems.map(f => at(chuan, f))
      const [v1, v2] = [at(v1Part.box, uprightCx), at(v2Part.box, uprightCx)]
      // Five verticals are centered in the em box and each 丨 bisects its 川 gap.
      expect(Math.abs((c1 + c3) / 2 - 500)).toBeLessThanOrEqual(5)
      expect(Math.abs(v1 - (c1 + c2) / 2)).toBeLessThanOrEqual(5)
      expect(Math.abs(v2 - (c2 + c3) / 2)).toBeLessThanOrEqual(5)
      // 川 | 丨 | 川 | 丨 | 川, with room for a stroke between each pair.
      const xs = [c1, v1, c2, v2, c3]
      for (let k = 1; k < xs.length; k++) expect(xs[k] - xs[k - 1]).toBeGreaterThan(100)

      // Both horizontal bars are centered at 500 with balanced overhangs past c1 and c3.
      for (const bar of [lowerBar, upperBar]) {
        expect(bar.box[0]).toBeGreaterThanOrEqual(0)
        expect(bar.box[2]).toBeLessThanOrEqual(1000)
        expect(midX(bar.box)).toBe(500)
        expect(bar.box[0]).toBeLessThan(c1)
        expect(bar.box[2]).toBeGreaterThan(c3)
        expect(Math.abs((c1 - bar.box[0]) - (bar.box[2] - c3))).toBeLessThanOrEqual(10)
      }
      expect(lowerBar.box[3]).toBeLessThan(upperBar.box[1])
    })
  }
})

describe('⿻川井 composition with donor cuts, fallback, exclusions, and modifiers', () => {
  it('uses synthetic 井 donor contours in sans and fangsong, matching sketch, separate, and plain modifiers', async () => {
    for (const [fontStyle, expectedOrigin] of [['sans', '井 from 井'], ['fangsong', '井 from 丨二一']]) {
      const source = makeSource(donors[fontStyle])
      const options = { fontStyle }
      const boxes = await sketch(source, '⿻川井', options)
      const drawn = await compose(source, '⿻川井', options)
      expect(drawn.parts.map(p => p.origin)).toEqual(['glyph 川', expectedOrigin])
      expect(boxes.map(p => p.box)).toEqual(drawn.parts.map(p => p.box))
      expect((await compose(source, '⿻川井', { ...options, separate: true })).d).toBe(drawn.d)
      for (const seq of ['⿻[:]川井', '⿻[x]川井']) {
        expect((await compose(source, seq, options)).d).toBe(drawn.d)
      }
    }
  })

  it('falls back to full-height standalone 井 when an auxiliary donor is missing, changed, or excluded', async () => {
    const options = { fontStyle: 'fangsong' }
    const synthetic = await compose(makeSource(donors.fangsong), '⿻川井', options)
    const missing = await compose(makeSource({}), '⿻川井', options)
    expect(missing.parts.map(p => p.origin)).toEqual(['glyph 川', 'glyph 井'])
    // Full-height standalone fallback box is substantially taller than the shortened donor box.
    const [, syntheticBox] = synthetic.parts.map(p => p.box)
    const [, fallbackBox] = missing.parts.map(p => p.box)
    expect(fallbackBox[3] - fallbackBox[1]).toBeGreaterThan((syntheticBox[3] - syntheticBox[1]) * 1.3)

    const altered = await compose(makeSource({ ...donors.fangsong, 丨: { G: { ...records.口.G, v: 1 } } }), '⿻川井', options)
    expect(altered.parts.map(p => p.origin)).toEqual(['glyph 川', 'glyph 井'])
    expect(altered.d).toBe(missing.d)

    const excludedDonor = await compose(makeSource(donors.fangsong), '⿻川井', { ...options, exclude: ['丨'] })
    expect(excludedDonor.parts.map(p => p.origin)).toEqual(['glyph 川', 'glyph 井'])
    expect(excludedDonor.d).toBe(missing.d)
  })
})

describe('⿻川井 with an overlay modifier', () => {
  const noted = note => Object.assign(['⿻', '川', '井'], { note })
  it('keeps the layout for the plain-overlay modifiers [:] and [x]', () => {
    for (const note of [':', 'x']) expect(referenceLayout(noted(note), 'sans')).toBe(referenceLayout(['⿻', '川', '井'], 'sans'))
  })
  it('leaves other modifiers to the parameterized overlay', () => {
    for (const note of ['xx,xx', '0:1']) expect(referenceLayout(noted(note), 'sans')).toBeNull()
  })
})
