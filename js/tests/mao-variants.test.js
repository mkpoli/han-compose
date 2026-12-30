import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { pointsBox } from '../src/geometry.js'
import { constants, character } from './fixtures/small-export.js'

const joined = '冒\u{E0101}', detached = '冒\u{E0103}'
const cloth = character('巾', [[50, 20, 230, 710]])
function make(fontStyle, exclude = [], native = null) {
  const rec = key => key === '巾' ? cloth : key === joined ? native : null
  return new Composer({ manifest: { constants, spelled: [] }, layout: null, rec, hosts: () => [], places: () => [] },
    { fontStyle, exclude })
}

for (const face of ['woodblock', 'fangsong', 'regular', 'pen-writing']) {
  test(face + ' joins the two bars of 冒 only in E0101', () => {
    const composer = make(face)
    const upper = key => composer.glyph(key).contours.filter(c => pointsBox(c.light)[1] > 390)
    expect(upper(joined)).toHaveLength(1)
    expect(upper(detached)).toHaveLength(3)
    for (const key of [joined, detached]) {
      expect(composer.compose('⿰巾' + key)).toHaveLength(2)
      expect(composer.cellLayout(composer.parse('⿰巾' + key)).map(p => p.leaf)).toEqual([0, 1])
      for (const donor of [key, '冒', ...face === 'pen-writing' ? ['二'] : []])
        expect(make(face, [donor]).glyph(key)).toBeFalsy()
    }
  })
}

test('uses an existing selector glyph and leaves other forms alone', () => {
  expect(make('regular', [], cloth).glyphRecord(joined)).toBe(cloth.G)
  for (const key of ['冒', '冒\u{E0100}', '冒\u{E0102}']) expect(make('regular').glyph(key)).toBeFalsy()
  for (const face of ['sans', 'serif']) expect(make(face).glyph(detached)).toBeFalsy()
})

test('the face cut supersedes the bundled Mincho outline but keeps its own metrics', () => {
  const fallback = { G: { ...cloth.G, v: 0, bundled: true } }
  const record = make('regular', [], fallback).rec(joined)
  expect(record.G).toBe(make('regular').glyphRecord(joined))
  expect(record.o).toBe(record.G.p.length)
  expect(make('serif', [], fallback).glyphRecord(joined)).toBe(fallback.G)
})
