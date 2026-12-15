import { describe, expect, it } from 'bun:test'
import { designedSources } from '../src/compose.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { referenceLayout } from '../src/reference-layout.js'
import { files, records, shards } from './fixtures/small-export.js'
// Noto Sans CJK (sans 井) and Zhuque FangSong 0.212 (fangsong 丨二一), SIL OFL 1.1.
import donors from './fixtures/chuan-jing-donors.json' with { type: 'json' }

// Stem centres as fractions of each face's 川 width, measured halfway down 川.
const CHUAN_STEMS = {
  sans: [0.192, 0.564, 0.957],
  serif: [0.201, 0.552, 0.923],
  woodblock: [0.245, 0.594, 0.937],
  fangsong: [0.299, 0.606, 0.933],
  regular: [0.255, 0.576, 0.919],
  'pen-writing': [0.247, 0.598, 0.965],
}

const at = (box, f) => box[0] + f * (box[2] - box[0])
const midX = box => (box[0] + box[2]) / 2

const makeSource = (extra = {}) => {
  const glyphs = { ...records, 川: records.口, 井: records.口, ...extra }
  const input = { ...files, ...shards('g', Object.entries(glyphs)) }
  return createSource(async key => input[key] === undefined ? null : Uint8Array.from(Buffer.from(input[key])).buffer)
}

describe('⿻川井 interleaves 川 with two shorter straight 丨 strokes in every face', () => {
  const tree = ['⿻', '川', '井']
  for (const [style, stems] of Object.entries(CHUAN_STEMS)) {
    it(`replaces 井's 丿 with a shorter straight 丨 and interleaves all five verticals in ${style}`, () => {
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
      // Fallback standalone 井 box stays full-height; synthetic donor box is shortened.
      expect(jingFallback[3] - jingFallback[1]).toBeGreaterThan(800)
      expect(donor.box[3] - donor.box[1]).toBeLessThan(650)

      const [v1Part, v2Part, lowerBar, upperBar] = donor.parts
      // Both uprights must come from a straight vertical contour (井[1] or 丨[0]), never 井[0]'s curved 丿.
      for (const upright of [v1Part, v2Part]) {
        expect(upright.char === '丨' || (upright.char === '井' && upright.indices.every(i => i === 1))).toBe(true)
        // Shorter than 川 on both top and bottom.
        expect(upright.box[1]).toBeGreaterThan(chuan[1] + 150)
        expect(upright.box[3]).toBeLessThan(chuan[3] - 100)
        // Still crosses both horizontal bars.
        expect(upright.box[1]).toBeLessThan(lowerBar.box[1])
        expect(upright.box[3]).toBeGreaterThan(upperBar.box[3])
      }

      const [c1, c2, c3] = stems.map(f => at(chuan, f))
      const [v1, v2] = [midX(v1Part.box), midX(v2Part.box)]
      // 川 | 丨 | 川 | 丨 | 川, with room for a stroke between each pair.
      const xs = [c1, v1, c2, v2, c3]
      for (let k = 1; k < xs.length; k++) expect(xs[k] - xs[k - 1]).toBeGreaterThan(100)

      // Both horizontal bars cross all three of 川's strokes and stay inside the em box.
      for (const bar of [lowerBar, upperBar]) {
        expect(bar.box[0]).toBeGreaterThanOrEqual(0)
        expect(bar.box[2]).toBeLessThanOrEqual(1000)
        expect(bar.box[0]).toBeLessThan(c1)
        expect(bar.box[2]).toBeGreaterThan(c3)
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
