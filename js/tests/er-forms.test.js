import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { erFoot } from '../src/er-forms.js'
import { pointsBox } from '../src/geometry.js'
import { constants } from './fixtures/small-export.js'
// Sans and FangSong records of 儿, 八 and 谷, from exports bdfd736a5724-sans-compose-layout-v4-f7
// and bc98276861c0-fangsong-compose-layout-v4-fangsong-f7.
import fixtures from './fixtures/er-forms.json'

const composer = fontStyle => new Composer({ manifest: { constants }, rec: key => fixtures[fontStyle][key] ?? null }, { fontStyle })
const box = glyph => pointsBox(glyph.contours.flatMap(contour => [...contour.light]))
const host = (c, ch) => {
  const glyph = c.glyph(ch)
  return { h: ch, k: glyph.contours.map((_, i) => i), b: box(glyph) }
}

it('reads the foot of the right stroke: 儿 ends in a bar, 八 and 谷-top taper to a point', () => {
  for (const style of ['sans', 'fangsong']) {
    const c = composer(style)
    const er = c.glyph('儿'), ba = c.glyph('八')
    const erFootWidth = erFoot(er, box(er)), baFootWidth = erFoot(ba, box(ba))
    expect(erFootWidth).not.toBeNull()
    expect(baFootWidth).not.toBeNull()
    expect(erFootWidth).toBeGreaterThan(baFootWidth + 0.08)
    expect(c.erScale()).not.toBeNull()
  }
})

it('takes 儿 only where its top stroke ends in the foot this face draws 儿 with', () => {
  for (const style of ['sans', 'fangsong']) {
    const c = composer(style)
    expect(c.hasTopEr(c.parse('⿰亻⿳儿𠆢口'))).toBe(true)
    expect(c.hasTopEr(c.parse('⿱宀儿'))).toBe(false)
    expect(c.erAgreesIn(c.glyph('儿'), c.parse('儿'))).toBe(true)
    expect(c.erAgreesIn(c.glyph('八'), c.parse('儿'))).toBe(false)
    expect(c.erAgreesIn(c.glyph('谷'), c.parse('⿳儿𠆢口'))).toBe(false)
    expect(c.erAgreesIn(c.glyph('谷'), c.parse('⿳八𠆢口'))).toBe(true)
    expect(c.erGlyph(c.parse('⿳儿𠆢口'), '谷')).toBeNull()
    expect(c.erGlyph(c.parse('⿳八𠆢口'), '谷')).toBe('谷')
  }
})

it('passes over a host cut whose 儿 is drawn as 八 and keeps one drawn as 儿', () => {
  for (const style of ['sans', 'fangsong']) {
    const c = composer(style)
    expect(c.hostErAgrees(host(c, '儿'), c.parse('儿'))).toBe(true)
    expect(c.hostErAgrees(host(c, '八'), c.parse('儿'))).toBe(false)
    expect(c.hostErAgrees(host(c, '谷'), c.parse('⿳儿𠆢口'))).toBe(false)
  }
})
