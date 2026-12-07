import { describe, expect, it } from 'bun:test'
import { designedSources } from '../src/compose.js'
import { referenceLayout } from '../src/reference-layout.js'

describe('⿱龸ド reference layout (Regular and Woodblock)', () => {
  const tree = ['⿱', '龸', 'ド']

  it('keeps Regular ド upright and clear of 龸 hook', () => {
    const entry = referenceLayout(tree, 'regular')
    expect(entry).not.toBeNull()
    const [, top] = entry.cells[0]
    const [, bot] = entry.cells[1]
    const botW = bot[2] - bot[0]
    const botH = bot[3] - bot[1]
    // Keep natural upright Katakana proportions rather than squashing ド vertically.
    expect(botW / botH).toBeLessThan(1.0)
    expect(botH).toBeGreaterThanOrEqual(620)
    // Top of ド stem sits tightly near 龸's lower band while dakuten clears the hook.
    expect(top[1]).toBeGreaterThanOrEqual(480)
    expect(bot[3]).toBeLessThanOrEqual(top[1] + 25)
  })

  it('builds Woodblock ド from native 卜 and 丶 donors with centered fallback', () => {
    const entry = referenceLayout(tree, 'woodblock')
    expect(entry).not.toBeNull()
    const donor = entry?.donors?.['ド']
    expect(donor && 'parts' in donor).toBe(true)
    const parts = 'parts' in donor ? donor.parts : []
    expect(parts.map(p => p.char)).toEqual(['卜', '丶', '丶'])
    const sources = designedSources(tree, 'woodblock')
    for (const ch of ['龸', 'ド', '卜', '丶']) {
      expect(sources).toContain(ch)
    }
    const [, fallbackBot] = entry.cells[1]
    expect((fallbackBot[2] - fallbackBot[0]) / (fallbackBot[3] - fallbackBot[1])).toBeLessThan(1.0)
  })

  for (const style of ['sans', 'serif', 'fangsong', 'pen-writing']) {
    it(`leaves ${style} untouched`, () => {
      expect(referenceLayout(tree, style)).toBeNull()
    })
  }
})
