import { expect, it } from 'bun:test'
import { componentDrawing, componentParts, isComponentForm, isGroupedForm } from '../src/component-forms.js'

const FACES = ['regular', 'pen-writing', 'woodblock', 'serif', 'fangsong', 'sans']

it('provides gate jambs ⿸厂コ, ⿹𠃌匚, and ⿰⿸厂コ⿹𠃌匚 across all six faces', () => {
  for (const style of FACES) {
    for (const key of ['⿸厂コ', '⿹𠃌匚']) {
      expect(isComponentForm(key, style)).toBe(true)
      expect(componentDrawing(key, style)?.d).toMatch(/^M/)
      expect(componentParts(key, undefined, style)?.length).toBe(1)
    }
    expect(isComponentForm('⿰⿸厂コ⿹𠃌匚', style)).toBe(true)
    expect(isGroupedForm('⿰⿸厂コ⿹𠃌匚', style)).toBe(false)
    expect(componentParts('⿰⿸厂コ⿹𠃌匚', undefined, style)?.length).toBe(1)
    if (style === 'sans' || style === 'serif') {
      const [placed] = componentParts('⿸厂コ', undefined, style) ?? []
      const hasHeavyDelta = placed.part.contours.some(c => c.light.some((v, i) => Math.abs(v - c.heavy[i]) > 1))
      expect(hasHeavyDelta).toBe(true)
    }
  }
})
