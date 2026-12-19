import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { headLean } from '../src/head-forms.js'
import { pointsBox } from '../src/geometry.js'
import { constants } from './fixtures/small-export.js'
// Sans records of 兹 and 慈 (dots over the bar), 茲 and 嬨 (grass through it) and 𬣐 (dots, though
// its sequence writes 茲), export 6290a89809fd-sans-compose-layout-v4-f7.
import records from './fixtures/head-twins.json'

const SEQUENCES = { '⿱兹心': '慈', '⿰女慈': '嬨', '⿰訁⿱茲心': '𬣐' }
const composer = (options = {}) => {
  const c = new Composer({ manifest: { constants }, rec: key => records[key] ?? null }, options)
  c.bySequence = key => SEQUENCES[key] ?? null
  return c
}
const box = glyph => pointsBox(glyph.contours.flatMap(contour => [...contour.light]))

it('reads the lean of the strokes over the bar: dots lean in, grass stands straight', () => {
  const c = composer()
  for (const ch of ['兹', '慈']) expect(headLean(c.glyph(ch), box(c.glyph(ch)))).toBeGreaterThan(0.3)
  for (const ch of ['茲', '嬨']) expect(headLean(c.glyph(ch), box(c.glyph(ch)))).toBeLessThan(0.05)
})

it('names the head each glyph draws, whatever its sequence writes', () => {
  const c = composer()
  expect(c.headOf('兹')).toBe('兹')
  expect(c.headOf('茲')).toBe('茲')
  expect(c.headOf('慈')).toBe('兹')
  expect(c.headIn(c.glyph('嬨'), box(c.glyph('嬨')))).toBe('茲')
  expect(c.headIn(c.glyph('𬣐'), box(c.glyph('𬣐')))).toBe('兹')
})

it('takes a glyph only where it draws the head the description writes', () => {
  const c = composer()
  expect(c.grassGlyph(c.parse('⿱兹心'), '慈')).toBe('慈')
  expect(c.grassGlyph(c.parse('⿰女慈'), '嬨')).toBeNull()
  expect(c.grassGlyph(c.parse('⿰女⿱兹心'), '嬨')).toBeNull()
  expect(c.grassGlyph(c.parse('⿰訁⿱茲心'), '𬣐')).toBeNull()
})

it('gives a description writing 茲 the glyph spelled with 兹 that draws 茲', () => {
  const c = composer()
  expect(c.grassGlyph(c.parse('⿰女⿱茲心'), null)).toBe('嬨')
  expect(c.grassGlyph(c.parse('⿱茲心'), null)).toBeNull()
})

it('passes over a host whose cut draws the other head', () => {
  const c = composer()
  const glyph = c.glyph('𬣐'), boxes = glyph.contours.map(contour => pointsBox(contour.light))
  // The cut of 𬣐 right of its 訁.
  const k = boxes.flatMap((b, i) => b[0] > 360 ? [i] : [])
  const host = { h: '𬣐', k, b: glyph.box }
  expect(c.hostGrassAgrees(host, c.parse('⿱茲心'))).toBe(false)
  expect(c.hostGrassAgrees({ ...host }, c.parse('⿱兹心'))).toBe(true)
})

it('keeps the lookup where the face does not tell its own 兹 from its 茲', () => {
  const c = new Composer({ manifest: { constants }, rec: key => key === '茲' ? null : records[key] ?? null })
  c.bySequence = key => SEQUENCES[key] ?? null
  expect(c.headScale()).toBeNull()
  expect(c.grassGlyph(c.parse('⿰女慈'), '嬨')).toBe('嬨')
})
