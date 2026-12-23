import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { svgPath } from '../src/geometry.js'
import { resolveShiTopForm, shiTopForms } from '../src/shi-forms.js'
import { shiTopOutline, shiTopPart } from '../src/shi-part.js'
import { onlyBundled } from '../src/local.js'
import { hasCustomComponent } from '../src/custom-forms.js'
import { constants } from './fixtures/small-export.js'

const FACES = ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']

it('resolves dot, vertical, and bar 礻 forms by id, entity, and IDS alias', () => {
  expect(shiTopForms.map(f => f.id)).toEqual(['dot', 'vertical', 'bar'])
  expect(resolveShiTopForm('dot')?.text).toBe('&VR-793B-01;')
  expect(resolveShiTopForm('&VR-793B-01;')?.id).toBe('dot')
  expect(resolveShiTopForm('⿱丶⿸㇇卜')?.id).toBe('dot')
  expect(resolveShiTopForm('vertical')?.text).toBe('&VR-793B-03;')
  expect(resolveShiTopForm('&VR-793B-03;')?.id).toBe('vertical')
  expect(resolveShiTopForm('⿱丨⿸㇇卜')?.id).toBe('vertical')
  expect(resolveShiTopForm('bar')?.text).toBe('&VR-793B-02;')
  expect(resolveShiTopForm('&VR-793B-02;')?.id).toBe('bar')
  expect(resolveShiTopForm('⿱一⿸㇇卜')?.id).toBe('bar')
  for (const text of ['&VR-793B-01;', '&VR-793B-02;', '&VR-793B-03;', '⿱丶⿸㇇卜', '⿱一⿸㇇卜', '⿱丨⿸㇇卜']) {
    expect(hasCustomComponent(text)).toBe(false)
    expect(onlyBundled(text)).toBe(true)
  }
})

it('supplies three distinct outlines (dot, vertical, bar) across all six faces', () => {
  for (const style of FACES) {
    const ids = ['dot', 'vertical', 'bar']
    const paths = ids.map(id => {
      const part = shiTopPart(id, style)
      expect(part.contours.length).toBeGreaterThanOrEqual(2)
      const svg = shiTopOutline(id, style)
      expect(svg.d).toBeTruthy()
      return svg.d
    })
    expect(new Set(paths).size).toBe(3)
  }
})

it('composes all three 礻 forms and IDS aliases standalone in every face', () => {
  for (const style of FACES) {
    const composer = new Composer({
      manifest: { constants },
      rec: () => null,
      hosts: () => [],
      places: () => [],
    }, { fontStyle: style })
    const dot = svgPath(composer.compose('&VR-793B-01;'))
    const dotAlias = svgPath(composer.compose('⿱丶⿸㇇卜'))
    const vert = svgPath(composer.compose('&VR-793B-03;'))
    const vertAlias = svgPath(composer.compose('⿱丨⿸㇇卜'))
    const bar = svgPath(composer.compose('&VR-793B-02;'))
    const barAlias = svgPath(composer.compose('⿱一⿸㇇卜'))
    expect(dot).toBe(dotAlias)
    expect(vert).toBe(vertAlias)
    expect(bar).toBe(barAlias)
    expect(new Set([dot, vert, bar]).size).toBe(3)
  }
})
