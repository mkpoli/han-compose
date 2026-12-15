import { describe, expect, it } from 'bun:test'
import { designedSources } from '../src/compose.js'
import { referenceLayout } from '../src/reference-layout.js'

describe('⿱由攵 reference layout (Serif, Woodblock, FangSong)', () => {
  const tree = ['⿱', '由', '攵']

  for (const style of ['serif', 'woodblock', 'fangsong']) {
    it(`provides native 胄/變 donor cuts with positive clearance in ${style}`, () => {
      const entry = referenceLayout(tree, style)
      expect(entry).not.toBeNull()
      expect(entry?.donors?.['由']?.char).toBe('胄')
      expect(entry?.donors?.['攵']?.char).toBe('變')

      const youBox = entry.donors['由'].box
      const puBox = entry.donors['攵'].box
      // 攵's top-left 丿 tucks tightly right under 由's bottom bar (just above 由's hanging vertical feet).
      expect(puBox[3]).toBeGreaterThan(youBox[1])
      expect(puBox[3] - youBox[1]).toBeLessThanOrEqual(80)

      const [, fallbackYou] = entry.cells[0]
      const [, fallbackPu] = entry.cells[1]
      expect(fallbackPu[3]).toBeGreaterThan(fallbackYou[1])
      expect(fallbackPu[3] - fallbackYou[1]).toBeLessThanOrEqual(80)

      const sources = designedSources(tree, style)
      for (const ch of ['由', '攵', '胄', '變']) {
        expect(sources).toContain(ch)
      }
    })
  }

  for (const style of ['sans', 'regular', 'pen-writing']) {
    it(`leaves ${style} on its existing learned composition`, () => {
      expect(referenceLayout(tree, style)).toBeNull()
    })
  }
})
