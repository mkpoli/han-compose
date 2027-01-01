import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { pointsBox } from '../src/geometry.js'
import { constants, character } from './fixtures/small-export.js'

const joined = '冒\u{E0101}', detached = '冒\u{E0103}'
const cloth = character('巾', [[50, 20, 230, 710]])
function make(fontStyle, exclude = [], native = null) {
  const rec = key => key === '巾' ? cloth : key === joined || key === detached ? native : null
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

for (const face of ['sans', 'serif']) {
  test(face + ' provides native E0101 and detached-bar E0103 without fallback', () => {
    const composer = make(face)
    const g1 = composer.glyph(joined)
    const g3 = composer.glyph(detached)
    expect(g1).toBeTruthy()
    expect(g3).toBeTruthy()
    expect(g1.contours.length).toBe(g3.contours.length)
    const bars1 = g1.contours.map(c => pointsBox(c.light)).filter(b => b[1] > 450 && b[3] - b[1] < 140)
    const bars3 = g3.contours.map(c => pointsBox(c.light)).filter(b => b[1] > 450 && b[3] - b[1] < 140)
    expect(bars1).toHaveLength(2)
    expect(bars3).toHaveLength(2)
    for (let i = 0; i < 2; i++) {
      expect(bars3[i][0]).toBeGreaterThan(bars1[i][0] + 50)
      expect(Math.abs(bars3[i][2] - bars1[i][2])).toBeLessThan(1)
    }
    for (const key of [joined, detached]) {
      expect(composer.compose('⿰巾' + key)).toHaveLength(2)
      expect(composer.cellLayout(composer.parse('⿰巾' + key)).map(p => p.leaf)).toEqual([0, 1])
      for (const donor of [key, '冒'])
        expect(make(face, [donor]).glyph(key)).toBeFalsy()
    }
  })
}

test('uses an existing native selector glyph (even with shape features) and leaves other forms alone', () => {
  const nativeWithFeatures = { ...cloth, f: [1, 0, 1] }
  expect(make('regular', [], nativeWithFeatures).glyphRecord(joined)).toBe(cloth.G)
  for (const key of ['冒', '冒\u{E0100}', '冒\u{E0102}']) expect(make('regular').glyph(key)).toBeFalsy()
})

test('all six faces supersede bundled Mincho and foreign fallbacks with native outlines and drop fallbacks when excluded', () => {
  const bundled = { G: { ...cloth.G, v: 0, bundled: true } }
  const foreign = { G: { ...cloth.G, v: 0, f: 1 } }
  for (const face of ['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing']) {
    for (const key of [joined, detached]) {
      for (const fb of [bundled, foreign]) {
        const record = make(face, [], fb).rec(key)
        expect(record).toBeTruthy()
        expect(record.G).toBe(make(face).glyphRecord(key))
        expect(record.G.bundled).toBeFalsy()
        expect(record.G.f).toBeFalsy()
        expect(record.o).toBe(record.G.p.length)
        for (const donor of [key, '冒', ...face === 'pen-writing' ? ['二'] : []])
          expect(make(face, [donor], fb).glyph(key)).toBeFalsy()
      }
    }
  }
})
