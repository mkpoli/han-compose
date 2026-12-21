import { expect, it } from 'bun:test'
import { componentDrawing, componentParts, isComponentForm } from '../src/component-forms.js'

const NON_NOTO = ['woodblock', 'fangsong', 'regular', 'pen-writing']

it('provides native open-bottom 𦥑 forms across all four non-Noto faces', () => {
  for (const style of NON_NOTO) {
    expect(isComponentForm('𦥑', style)).toBe(true)
    expect(componentDrawing('𦥑', style)?.d).toMatch(/^M/)
    const parts = componentParts('𦥑', undefined, style)
    expect(parts?.length).toBe(1)
    // Open-bottom 𦥑 consists of two separate left/right contours.
    expect(parts[0].part.contours.length).toBe(2)
  }
})
