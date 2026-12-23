import { expect, it } from 'bun:test'
import { componentDrawing, componentParts, isComponentForm, isGroupedForm } from '../src/component-forms.js'

const FACES = ['regular', 'pen-writing', 'woodblock', 'serif', 'fangsong', 'sans']

it('provides open-top (⿸厂コ/⿹𠃌匚), 2-bar (⿾尸/⿰尸⿾尸), and detached-top (⿾戸/⿰戸⿾戸) gate jambs across all six faces', () => {
  for (const style of FACES) {
    const halves = new Set(['⿸厂コ', '⿹𠃌匚', '⿾尸', '#(-𠃌丨b一)', '⿾戸', '⿾户', '⿱一⿾尸', '⿱一#(-𠃌丨b一)'])
    for (const key of [
      '⿸厂コ', '⿹𠃌匚', '⿾尸', '#(-𠃌丨b一)', '⿾戸', '⿾户', '⿱一⿾尸', '⿱一#(-𠃌丨b一)',
      '⿰⿸厂コ⿹𠃌匚', '⿰⿸厂コ⿾尸', '⿰⿸厂コ#(-𠃌丨b一)', '⿰⿸厂コ⿾戸', '⿰⿸厂コ⿱一⿾尸',
      '⿰尸⿹𠃌匚', '⿰尸⿾尸', '⿰尸#(-𠃌丨b一)', '⿰尸⿾戸', '⿰尸⿱一⿾尸',
      '⿰戸⿹𠃌匚', '⿰户⿹𠃌匚', '⿰⿱一尸⿹𠃌匚',
      '⿰戸⿾尸', '⿰户⿾尸', '⿰戸#(-𠃌丨b一)', '⿰⿱一尸⿾尸', '⿰⿱一尸#(-𠃌丨b一)',
      '⿰戸⿾戸', '⿰户⿾戸', '⿰戸⿾户', '⿰戸⿱一⿾尸', '⿰⿱一尸⿱一#(-𠃌丨b一)',
    ]) {
      expect(isComponentForm(key, style)).toBe(true)
      expect(isGroupedForm(key, style)).toBe(!halves.has(key))
      expect(componentDrawing(key, style)?.d).toMatch(/^M/)
      expect(componentParts(key, undefined, style)?.length).toBe(halves.has(key) ? 1 : 2)
    }
    if (style === 'sans' || style === 'serif') {
      for (const key of ['⿸厂コ', '⿹𠃌匚', '⿰尸⿹𠃌匚', '⿰⿸厂コ⿾尸', '⿰⿸厂コ⿾戸', '⿰尸⿾戸', '⿰戸⿹𠃌匚', '⿾尸', '⿾戸', '⿰戸⿾戸']) {
        const [placed] = componentParts(key, undefined, style) ?? []
        const hasHeavyDelta = placed.part.contours.some(c => c.light.some((v, i) => Math.abs(v - c.heavy[i]) > 1))
        expect(hasHeavyDelta).toBe(true)
      }
    }
  }
})

it('uses a horizontal top in the contextual 户 gate spelling', () => {
  for (const style of FACES) {
    expect(componentDrawing('⿰户⿹𠃌匚', style)?.d).toBe(componentDrawing('⿰戸⿹𠃌匚', style)?.d)
    expect(isComponentForm('户', style)).toBe(false)
  }
})

it('retains full descenders on both open jambs', () => {
  for (const style of FACES) {
    for (const key of ['⿸厂コ', '⿹𠃌匚']) {
      const [placed] = componentParts(key, undefined, style) ?? []
      const [, bottom, , top] = placed.part.box
      expect(top - bottom).toBeGreaterThan(600)
      expect(bottom).toBeLessThan(50)
    }
  }
})
