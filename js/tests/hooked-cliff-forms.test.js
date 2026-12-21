import { expect, it } from 'bun:test'
import { componentDrawing, componentParts, isComponentForm, isGroupedForm } from '../src/component-forms.js'
import { Composer } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }

const FACES = ['regular', 'pen-writing', 'woodblock', 'serif', 'fangsong', 'sans']
const keyOf = node => Array.isArray(node) ? node[0] + node.slice(1).map(keyOf).join('') : node

it('provides {84}, {13}, and grouped ⿱⺊{84} forms across all six faces', () => {
  for (const style of FACES) {
    for (const key of ['{84}', '&CDP-88E2;', '&X-00083;', '#(-乛丿)']) {
      expect(isComponentForm(key, style)).toBe(true)
      expect(componentDrawing(key, style)?.d).toMatch(/^M/)
      expect(componentParts(key, style)?.length).toBe(1)
    }
    for (const key of ['{13}', '&GT-K00880;', '&X-00013;']) {
      expect(isComponentForm(key, style)).toBe(true)
      expect(componentDrawing(key, style)?.d).toMatch(/^M/)
      expect(componentParts(key, style)?.length).toBe(1)
    }
    for (const key of ['⿱⺊{84}', '⿱⺊&CDP-88E2;', '⿱⺊&X-00083;', '⿱⺊#(-乛丿)']) {
      expect(isComponentForm(key, style)).toBe(true)
      expect(isGroupedForm(key, style)).toBe(true)
      expect(componentParts(key, style)?.length).toBe(2)
    }
    if (style === 'sans' || style === 'serif') {
      const [placed] = componentParts('{84}', style) ?? []
      const hasHeavyDelta = placed.part.contours.some(c => c.light.some((v, i) => Math.abs(v - c.heavy[i]) > 1))
      expect(hasHeavyDelta).toBe(true)
    }
  }
})

it('regroups ⿱⺊⿸{84}X into ⿸⿱⺊{84}X while keeping leaf order unchanged', () => {
  const emptyStore = {
    manifest: { constants, spelled: [] }, layout: {}, missing: () => false, rec: () => null,
    hosts: () => [], places: () => [], kin: () => [],
  }
  for (const style of FACES) {
    const composer = new Composer(emptyStore, { fontStyle: style })
    const tree = ['⿰', ['⿱', '⺊', ['⿸', '{84}', ['⿱', '一', '貝']]], '攵']
    const normalized = composer.normalizeFormRuns(tree)
    expect(keyOf(normalized)).toBe('⿰⿸⿱⺊{84}⿱一貝攵')
    // Non-enclosure prepared crowns (e.g. ⿱宀儿) must stay ungrouped.
    const unrelated = ['⿱', '宀', ['⿸', '儿', '木']]
    expect(keyOf(composer.normalizeFormRuns(unrelated))).toBe('⿱宀⿸儿木')
  }
})
