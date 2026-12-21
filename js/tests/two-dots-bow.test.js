import { describe, expect, it } from 'bun:test'
import { designedSources } from '../src/compose.js'
import { referenceLayout } from '../src/reference-layout.js'

const FACES = [
  ['sans', '弱'],
  ['serif', '弱'],
  ['woodblock', '习'],
  ['fangsong', '弱'],
  ['regular', '弱'],
  ['pen-writing', '弱'],
]

describe('⿹弓冫 reference layout across all six faces', () => {
  const tree = ['⿹', '弓', '冫']

  for (const [style, donorChar] of FACES) {
    it(`seats native ${donorChar}-donor 冫 inside 弓 lower-left cavity in ${style}`, () => {
      const entry = referenceLayout(tree, style)
      expect(entry).not.toBeNull()
      expect(referenceLayout(['⿻', '弓', '冫'], style)).toBeNull()
      const donor = entry?.donors?.['冫']
      expect(donor && 'char' in donor ? donor.char : null).toBe(donorChar)
      expect(donor && 'digest' in donor ? donor.digest.length : 0).toBe(64)

      const sources = designedSources(tree, style)
      expect(sources).toContain('弓')
      expect(sources).toContain('冫')
      expect(sources).toContain(donorChar)

      const [, bowBox] = entry.cells[0]
      const iceBox = donor && 'box' in donor ? donor.box : entry.cells[1][1]
      const bowMidX = (bowBox[0] + bowBox[2]) / 2
      const bowMidY = (bowBox[1] + bowBox[3]) / 2
      expect(iceBox[3]).toBeLessThan(bowMidY)
      expect(iceBox[2]).toBeLessThan(bowBox[2] - 250)
      expect((iceBox[0] + iceBox[2]) / 2).toBeLessThan(bowMidX)
    })
  }
})
