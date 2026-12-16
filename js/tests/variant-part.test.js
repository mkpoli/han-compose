import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { drawnContours, partInk, partOf, pointsBox, union } from '../src/geometry.js'
import faces from './fixtures/fu-variant.json'
import { character, constants } from './fixtures/small-export.js'

const SELECTOR = '\u{E0101}'
// 禺's two shapes as boxes: a frame, and with the sequence a bar crossing its left side.
const plain = [[200, 0, 260, 800], [740, 0, 800, 800], [200, 740, 800, 800]]
const crossed = [[200, 0, 260, 800], [740, 0, 800, 800], [200, 740, 800, 800], [0, 300, 260, 400]]
const cut = (h, boxes) => { const { G, ink } = character(h, boxes); return { h, op: '⿰', ok: ['木'], si: ink, d: 0, j: 1, v: 1, b: G.b, p: G.p } }
const hosts = { 'R\t禺': [cut('偶', plain), cut('湡', crossed.map(([a, b, c, d]) => [a + 5, b, c + 5, d]))] }
const records = {
  木: character('木', [[100, -60, 900, 0], [470, -80, 530, 820]]),
  禺: { ...character('禺', plain), f: [1, 2, 3], u: { R: [[0, 0, 1, 1], [1, 1, 1, 1], 9] }, P: ['R'], s: '⿻日禸' },
  ['禺' + SELECTOR]: character('禺', crossed),
  // A sequence the export records a layout of its own for.
  ['木' + SELECTOR]: { ...character('木', plain), f: [9] },
}
const composer = new Composer({ manifest: { constants, spelled: [] }, layout: null,
  rec: key => records[key] ?? null, hosts: (key, place) => hosts[`${place}\t${key}`] ?? [], places: () => [] })

test('a variation sequence is laid out as its base in its own outline, and spells no description', () => {
  const record = composer.rec('禺' + SELECTOR)
  expect(record.f).toEqual([1, 2, 3])
  expect(record.u).toEqual(records.禺.u)
  expect(record.G).toBe(records['禺' + SELECTOR].G)
  expect(record.o).toBe(4)
  expect(record.s).toBeUndefined()
})

test('a sequence with a layout of its own keeps it, and one the export lacks has no record', () => {
  expect(composer.rec('木' + SELECTOR).f).toEqual([9])
  expect(composer.rec('禺\u{E0102}')).toBe(null)
})

test('a variation sequence takes no cut of its base, which may draw another shape', () => {
  expect(composer.hostsOf('禺', 'R').map(h => h.h)).toEqual(['偶', '湡'])
  expect(composer.hostsOf('禺' + SELECTOR, 'R')).toEqual([])
})

test('a sequence whose base has no record is drawn from its own outline', () => {
  const orphan = new Composer({ manifest: { constants, spelled: [] }, layout: null,
    rec: key => key === '禺' ? null : records[key] ?? null, hosts: () => [], places: () => [] })
  expect(orphan.compose('⿰木禺' + SELECTOR).map(part => part.origin)).toContain('glyph 禺' + SELECTOR)
})

const variant = '負' + SELECTOR
const stack = '⿱' + variant + '⿰貝貝'
const shell = character('貝', [[200, 100, 800, 750], [200, 0, 350, 100], [650, 0, 800, 100]])
const fu = { ...character('負', [[200, 600, 800, 820], [200, 100, 800, 550]]), s: '⿱⺈貝', f: [1, 2] }
const fuStore = extra => {
  const entries = { 負: fu, 貝: shell, 賏: { s: '⿰貝貝' }, ...extra }
  return {
    manifest: { constants, spelled: [] }, layout: null,
    rec: key => entries[key] ?? null,
    identity: key => key === '⿰貝貝' ? { e: '賏' } : key === '賏' ? { s: '⿰貝貝' } : null,
    hosts: () => [], places: () => [],
  }
}

test('a native 負󠄁 takes precedence over the cut, including in a separated drawing', () => {
  const native = character('負', [[150, 600, 850, 820], [200, 100, 800, 550], [450, 600, 530, 820]])
  for (const fontStyle of ['sans', 'serif']) {
    for (const separate of [false, true]) {
      const draw = new Composer(fuStore({ [variant]: native }), { fontStyle, separate })
      expect(draw.glyphRecord(variant)).toBe(native.G)
      expect(draw.compose(stack).map(p => p.origin)).toEqual(['glyph ' + variant, 'glyph 貝', 'glyph 貝'])
      expect([...draw.missingGlyphs]).toEqual([])
    }
  }
})

// Native 負 and 召 from Zhuque, TW-Kai, Woodblock and Kureedo Full.
// No standalone 刀 is supplied here, so a change to either cut cannot go unnoticed.
for (const [fontStyle, face] of Object.entries(faces)) {
  test(`${fontStyle} places the complete 負󠄁 with the proportions of 負`, () => {
    const store = fuStore({
      負: { ...fu, G: face.負, ink: partInk(partOf(face.負)) },
      召: { G: face.召 },
    })
    for (const separate of [false, true]) {
      const draw = new Composer(store, { fontStyle, separate })
      const record = draw.rec(variant)
      expect(record.s).toBeUndefined()
      expect(record.f).toEqual(fu.f)
      const solo = draw.compose(variant)
      const joined = draw.compose(stack)
      expect(solo.map(p => p.origin)).toEqual(['glyph ' + variant])
      expect(joined.map(p => p.origin)).toEqual(['glyph ' + variant, 'glyph 貝', 'glyph 貝'])
      expect([...draw.missingGlyphs]).toEqual([])

      // The body and feet retain their native coordinates. Both placements
      // must keep the head shorter and narrower than the whole 貝.
      const glyph = partOf(record.G)
      expect(glyph.box).toEqual(face.負.b)
      const ink = union(glyph.contours.map(c => pointsBox(c.light)))
      ink.forEach((v, i) => expect(Math.abs(v - face.負.b[i])).toBeLessThan(0.25))
      const lower = partOf(face.負).contours.filter(c => pointsBox(c.light)[3] < 540)
      expect(glyph.contours.slice(1, -1)).toEqual(lower)
      for (const top of [solo[0], joined[0]]) {
        const boxes = drawnContours(top).map(pointsBox)
        const [x0, y0, x1, y1] = union(boxes.slice(0, -1))
        const [left, bottom, right, ceiling] = boxes.at(-1)
        const width = (right - left) / (x1 - x0)
        const height = (ceiling - bottom) / (ceiling - y0)
        expect(width).toBeGreaterThan(0.8)
        expect(width).toBeLessThan(1)
        expect(height).toBeGreaterThan(0.28)
        expect(height).toBeLessThan(0.45)
        expect(bottom).toBeLessThan(y1)
      }
    }
  })
}

test('unknown outlines fit 刀 and 貝 as one glyph and only explicit 賏 counts as missing', () => {
  const blade = character('刀', [[200, 500, 800, 580], [450, 100, 530, 580]])
  const draw = new Composer(fuStore({ 刀: blade }), { fontStyle: 'fangsong' })
  expect(draw.compose(stack).map(p => p.origin)).toEqual(['glyph ' + variant, 'glyph 貝', 'glyph 貝'])
  expect(draw.glyph(variant).box).toEqual(fu.G.b)
  expect([...draw.missingGlyphs]).toEqual([])
  draw.compose('賏')
  expect([...draw.missingGlyphs]).toEqual(['賏'])
})
