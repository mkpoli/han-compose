import { describe, expect, it } from 'bun:test'
import { designedSources } from '../src/compose.js'
import { referenceLayout } from '../src/reference-layout.js'

// Stem centres as fractions of each face's glyph width: 川's three strokes and 井's two
// uprights, measured halfway down 川 and between 井's two bars.
const STEMS = {
  sans: { chuan: [0.192, 0.564, 0.957], jing: [0.3, 0.705] },
  serif: { chuan: [0.201, 0.552, 0.923], jing: [0.326, 0.671] },
  woodblock: { chuan: [0.245, 0.594, 0.937], jing: [0.337, 0.663] },
  fangsong: { chuan: [0.299, 0.606, 0.933], jing: [0.38, 0.647] },
  regular: { chuan: [0.255, 0.576, 0.919], jing: [0.356, 0.618] },
  'pen-writing': { chuan: [0.247, 0.598, 0.965], jing: [0.36, 0.655] },
}

const at = (box, f) => box[0] + f * (box[2] - box[0])

describe('⿻川井 interleaves 川 with 井 in every face', () => {
  const tree = ['⿻', '川', '井']
  for (const [style, stems] of Object.entries(STEMS)) {
    it(`alternates 川 and 井 uprights in ${style}`, () => {
      const entry = referenceLayout(tree, style)
      expect(entry).not.toBeNull()
      expect(designedSources(tree, style)).toEqual(expect.arrayContaining(['川', '井']))
      const [[c, chuan], [j, jing]] = entry.cells
      expect([c, j]).toEqual(['川', '井'])
      for (const box of [chuan, jing]) {
        expect(box[0]).toBeGreaterThanOrEqual(0)
        expect(box[2]).toBeLessThanOrEqual(1000)
      }
      const [c1, c2, c3] = stems.chuan.map(f => at(chuan, f))
      const [v1, v2] = stems.jing.map(f => at(jing, f))
      // 川 | 井 | 川 | 井 | 川, with room for a stroke between each pair.
      const xs = [c1, v1, c2, v2, c3]
      for (let k = 1; k < xs.length; k++) expect(xs[k] - xs[k - 1]).toBeGreaterThan(80)
      // 井's bars cross all three of 川's strokes.
      expect(jing[0]).toBeLessThan(c1)
      expect(jing[2]).toBeGreaterThan(c3)
    })
  }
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
