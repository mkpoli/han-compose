import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { constants } from './fixtures/small-export.js'
// Sans records of 菄 (its head split in two), 花 and 艹 (joined), export 6290a89809fd-sans-compose-layout-v4-f7.
import records from './fixtures/grass-heads.json'

const JOINED = '艹\u{E0100}', INWARD = '艹\u{E0101}', SPLIT = '艹\u{E0102}'
const composer = () => {
  const c = new Composer({ manifest: { constants }, rec: key => records[key] ?? null })
  // The identity table of the export, for the two sequences used here.
  c.bySequence = key => ({ '⿱艹東': '菄', '⿱艹化': '花' })[key] ?? null
  return c
}

it('takes a character\'s glyph only where each grass head is drawn as the description writes it', () => {
  const c = composer()
  expect(c.grassGlyph(c.parse('⿱艹東'), '菄')).toBeNull()
  expect(c.grassGlyph(c.parse(`⿱${JOINED}東`), '菄')).toBeNull()
  expect(c.grassGlyph(c.parse('⿱艹化'), '花')).toBe('花')
})

it('gives a split head the glyph that splits it, and an inward head none', () => {
  const c = composer()
  expect(c.grassGlyph(c.parse(`⿱${SPLIT}東`), null)).toBe('菄')
  expect(c.grassGlyph(c.parse('⿱⺿東'), null)).toBe('菄')
  expect(c.grassGlyph(c.parse(`⿱${SPLIT}化`), null)).toBeNull()
  expect(c.grassGlyph(c.parse(`⿱${INWARD}東`), null)).toBeNull()
})

it('keeps the lookup of a description with no grass head, of an excluded character, and in other faces', () => {
  const c = composer()
  expect(c.grassGlyph(c.parse('⿰木東'), '棟')).toBe('棟')
  const excluding = new Composer({ manifest: { constants }, rec: key => records[key] ?? null }, { exclude: ['菄'] })
  expect(excluding.grassGlyph(excluding.parse('⿱艹東'), '菄')).toBe('菄')
  const serif = new Composer({ manifest: { constants }, rec: key => records[key] ?? null }, { fontStyle: 'serif' })
  expect(serif.grassGlyph(serif.parse('⿱艹東'), '菄')).toBe('菄')
})
