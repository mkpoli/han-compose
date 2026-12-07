import { describe, expect, it } from 'bun:test'
import { referenceLayout } from '../src/reference-layout.js'

describe('⿱龸ド Regular reference layout', () => {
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

  for (const style of ['sans', 'serif', 'woodblock', 'fangsong', 'pen-writing']) {
    it(`leaves ${style} untouched`, () => {
      expect(referenceLayout(tree, style)).toBeNull()
    })
  }
})
