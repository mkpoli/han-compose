import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { pointsBox } from '../src/geometry.js'
import { constants, character } from './fixtures/small-export.js'

const rising = '幵\u{E0102}', level = '幵\u{E0103}'
const metal = character('釒', [[50, 20, 230, 710]])
function make(fontStyle, exclude = [], native = null) {
  const rec = key => key === '釒' ? metal : key === rising ? native : null
  return new Composer({ manifest: { constants, spelled: [] }, layout: null, rec, hosts: () => [], places: () => [] },
    { fontStyle, exclude })
}

function rise(glyph) {
  const left = glyph.contours.find(c => pointsBox(c.light)[2] < 500)
  const bar = [[], []]
  for (let i = 0; i < left.light.length; i += 2) {
    const x = left.light[i], y = left.light[i + 1]
    if (y > 180 && y < 590 && (x < 170 || x > 394)) bar[+(x > 394)].push(y)
  }
  expect(bar.every(ys => ys.length > 0)).toBe(true)
  return Math.max(...bar[1]) - Math.max(...bar[0])
}

for (const face of ['woodblock', 'fangsong', 'regular', 'pen-writing']) {
  test(face + ' distinguishes both crossbars of 幵 and preserves one leaf per operand', () => {
    const composer = make(face)
    expect(rise(composer.glyph(rising)) - rise(composer.glyph(level))).toBeGreaterThan(50)
    for (const key of [rising, level]) {
      expect(composer.compose('⿰釒' + key)).toHaveLength(2)
      expect(composer.cellLayout(composer.parse('⿰釒' + key)).map(p => p.leaf)).toEqual([0, 1])
      expect(make(face, [key]).glyph(key)).toBeFalsy()
      if (face !== 'fangsong') expect(make(face, ['幵']).glyph(key)).toBeFalsy()
      if (face !== 'woodblock' || key === level) expect(make(face, ['开']).glyph(key)).toBeFalsy()
    }
  })
}

test('supersedes only bundled stand-ins and leaves unselected 幵 alone', () => {
  expect(make('regular', [], metal).glyphRecord(rising)).toBe(metal.G)
  const bundled = { G: { ...metal.G, bundled: true, v: 0 } }
  expect(make('regular', [], bundled).glyphRecord(rising)).toBe(make('regular').glyphRecord(rising))
  for (const key of ['幵', '幵\u{E0100}', '幵\u{E0101}']) expect(make('regular').glyph(key)).toBeFalsy()
  for (const face of ['sans', 'serif']) expect(make(face).glyphRecord(rising)).toBeFalsy()
})
