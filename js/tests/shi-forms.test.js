import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { resolveShiTopForm, shiTopForms } from '../src/shi-forms.js'
import { shiTopOutline, shiTopPart } from '../src/shi-part.js'
import { onlyBundled } from '../src/local.js'
import { hasCustomComponent } from '../src/custom-forms.js'
import { constants } from './fixtures/small-export.js'

const FACES = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']

it('resolves dotted and horizontal-bar 礻 forms by id, entity, and IDS alias', () => {
  expect(shiTopForms.map(f => f.id)).toEqual(['dot', 'bar'])
  expect(resolveShiTopForm('dot')?.text).toBe('&VR-793B-01;')
  expect(resolveShiTopForm('&VR-793B-01;')?.id).toBe('dot')
  expect(resolveShiTopForm('bar')?.text).toBe('&VR-793B-02;')
  expect(resolveShiTopForm('&VR-793B-02;')?.id).toBe('bar')
  expect(resolveShiTopForm('⿱一⿸㇇卜')?.id).toBe('bar')
  expect(hasCustomComponent('&VR-793B-02;')).toBe(false)
  expect(onlyBundled('&VR-793B-02;')).toBe(true)
  expect(onlyBundled('⿱一⿸㇇卜')).toBe(true)
})

it('supplies distinct dot and bar outlines across all six faces', () => {
  for (const style of FACES) {
    const dotPart = shiTopPart('dot', style)
    const barPart = shiTopPart('bar', style)
    expect(dotPart.contours.length).toBeGreaterThanOrEqual(2)
    expect(barPart.contours.length).toBeGreaterThanOrEqual(2)
    const dotSvg = shiTopOutline('dot', style)
    const barSvg = shiTopOutline('bar', style)
    expect(dotSvg.d).toBeTruthy()
    expect(barSvg.d).toBeTruthy()
    expect(barSvg.d).not.toBe(dotSvg.d)
  }
})

it('composes &VR-793B-01;, &VR-793B-02;, and ⿱一⿸㇇卜 standalone in every face', () => {
  for (const style of FACES) {
    const composer = new Composer({
      manifest: { constants },
      rec: () => null,
      hosts: () => [],
      places: () => [],
    }, { fontStyle: style })
    const dot = composer.compose('&VR-793B-01;')
    const bar = composer.compose('&VR-793B-02;')
    const ids = composer.compose('⿱一⿸㇇卜')
    expect(dot).toHaveLength(1)
    expect(bar).toHaveLength(1)
    expect(ids).toHaveLength(1)
    expect(bar[0].origin).toContain('bar')
    expect(ids[0].origin).toBe(bar[0].origin)
  }
})
