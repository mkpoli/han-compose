import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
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

test('負 + U+E0101 keeps its native IVS glyph when present, and composes from ⿱刀貝 when absent', () => {
  const blade = character('刀', [[200, 500, 800, 580], [450, 100, 530, 580]])
  const shell = character('貝', [[200, 100, 800, 750], [200, 0, 350, 100], [650, 0, 800, 100]])
  const fu = character('負', [[200, 600, 800, 820], [200, 100, 800, 550]])
  const fuVs18 = character('負', [[150, 600, 850, 820], [200, 100, 800, 550], [450, 600, 530, 820]])
  const baseStore = extra => ({
    manifest: { constants, spelled: [] },
    layout: null,
    rec: key => ({ 刀: blade, 貝: shell, 負: fu, 賏: { s: '⿰貝貝' }, ...extra })[key] ?? null,
    identity: key => key === '⿰貝貝' ? { e: '賏' } : key === '賏' ? { s: '⿰貝貝' } : null,
    hosts: () => [],
    places: () => [],
  })

  // Export with native 負󠄁 keeps its own IVS glyph even when squeezed in the top slot.
  const native = new Composer(baseStore({ ['負' + SELECTOR]: fuVs18 }), { fontStyle: 'sans' })
  expect(native.compose('⿱負' + SELECTOR + '⿰貝貝').map(p => p.origin)).toEqual(['glyph 負' + SELECTOR, 'glyph 貝', 'glyph 貝'])
  expect([...native.missingGlyphs]).toEqual([])

  // Export lacking 負󠄁 and 賏 composes ⿱刀貝 and ⿰貝貝 natively without flagging either as missing.
  const brush = new Composer(baseStore({}), { fontStyle: 'fangsong' })
  expect(brush.compose('⿱負' + SELECTOR + '⿰貝貝').map(p => p.origin)).toEqual(['glyph 刀', 'glyph 貝', 'glyph 貝', 'glyph 貝'])
  expect([...brush.missingGlyphs]).toEqual([])

  // Writing the missing encoded character 賏 directly still reports it in missingGlyphs.
  brush.compose('賏')
  expect([...brush.missingGlyphs]).toEqual(['賏'])
})
