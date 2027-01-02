import { expect, test } from 'bun:test'
import { brushFace, componentRecord, containsComponentForm, ownFormsOnly } from '../src/component-forms.js'
import { Composer } from '../src/compose.js'
import { constants } from './fixtures/small-export.js'
import woodblockPig from './fixtures/woodblock-pig.json' with { type: 'json' }

test('woodblock keeps to its own font and is no brush face', () => {
  expect(ownFormsOnly('woodblock')).toBe(true)
  expect(brushFace('woodblock')).toBe(false)
  for (const style of ['regular', 'pen-writing', 'fangsong']) expect(brushFace(style) && ownFormsOnly(style)).toBe(true)
  for (const style of ['sans', 'serif']) expect(brushFace(style) || ownFormsOnly(style)).toBe(false)
})

test('no bundled Noto form stands in for a woodblock component', () => {
  // ⿱文厂 is a bundled form of the Sans face.
  expect(containsComponentForm('⿱文厂', 'sans')).toBe(true)
  expect(componentRecord('⿱文厂', 'sans')).not.toBe(null)
  expect(containsComponentForm('⿱文厂', 'woodblock')).toBe(false)
  expect(componentRecord('⿱文厂', 'woodblock')).toBe(null)
})

test('woodblock cuts the middle left-falling stroke out of ㇯[1]豕㇒ while keeping the right strokes', () => {
  const data = { manifest: { constants, spelled: [] }, layout: null,
    rec: key => key === '豕' ? { G: woodblockPig } : null, hosts: () => [], places: () => [] }
  const drawn = new Composer(data, { fontStyle: 'woodblock' }).compose('㇯[1]豕㇒')
  expect(drawn.map(part => part.origin)).toEqual(['glyph 豕 minus ㇒'])
  expect(drawn[0].part.contours).toHaveLength(2)
  const separated = new Composer(data, { fontStyle: 'woodblock', separate: true }).compose('㇯[1]豕㇒')
  expect(separated.map(part => [part.origin, Boolean(part.cut)])).toEqual([
    ['glyph 豕 minus ㇒', false],
    ['stroke of 豕', true],
  ])
})
