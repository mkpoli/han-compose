import { expect, test } from 'bun:test'
import { Composer, designedSources } from '../src/compose.js'
import { drawnContours, fill, mapped, partInk, partOf, pointsBox, rings, union } from '../src/geometry.js'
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
const hooked = '負\u{E0102}'
const stack = '⿱' + variant + '⿰貝貝'
const hookedStack = '⿱' + hooked + '⿰貝貝'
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

test('native 負󠄁 and 負󠄂 take precedence over cuts, including in a separated drawing', () => {
  const native = character('負', [[150, 600, 850, 820], [200, 100, 800, 550], [450, 600, 530, 820]])
  const nativeHook = character('負', [[150, 730, 850, 820], [780, 600, 850, 730], [200, 100, 800, 550]])
  const store = fuStore({ [variant]: native, [hooked]: nativeHook, 負: { ...fu, G: faces.kaisho.負 }, 召: { G: faces.kaisho.召 } })
  for (const fontStyle of ['sans', 'serif']) {
    expect(designedSources(hooked, fontStyle)).toEqual([])
    for (const separate of [false, true]) {
      const draw = new Composer(store, { fontStyle, separate })
      expect(draw.glyphRecord(variant)).toBe(native.G)
      expect(draw.glyphRecord(hooked)).toBe(nativeHook.G)
      expect(draw.compose(stack).map(p => p.origin)).toEqual(['glyph ' + variant, 'glyph 貝', 'glyph 貝'])
      expect(draw.compose(hookedStack).map(p => p.origin)).toEqual(['glyph ' + hooked, 'glyph 貝', 'glyph 貝'])
      expect([...draw.missingGlyphs]).toEqual([])
    }
  }
})

// Native 負 and 召 from Zhuque, TW-Kai, Woodblock and Kureedo Full.
// Only VS18 needs 召. Neither standalone 刀 nor 勹 is supplied.
for (const [fontStyle, face] of Object.entries(faces)) {
  const store = fuStore({
    負: { ...fu, G: face.負, ink: partInk(partOf(face.負)) },
    召: { G: face.召 },
  })
  test(`${fontStyle} places the complete 負󠄁 with the proportions of 負`, () => {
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

  test(`${fontStyle} keeps the 丿 and 貝 of 負 with a free hook in 負󠄂`, () => {
    expect(designedSources(hooked, fontStyle)).toEqual(['負', '勹', '貝'])
    const base = partOf(face.負)
    const blade = new Composer(store, { fontStyle }).glyph(variant)
    const brush = { ...store, manifest: { ...store.manifest, weighted: false } }
    for (const separate of [false, true]) {
      const draw = new Composer(brush, { fontStyle, separate, exclude: ['召'] })
      const record = draw.rec(hooked)
      expect(record.s).toBeUndefined()
      expect(record.f).toEqual(fu.f)
      const solo = draw.compose(hooked)
      const joined = draw.compose(hookedStack)
      expect(solo.map(p => p.origin)).toEqual(['glyph ' + hooked])
      expect(joined.map(p => p.origin)).toEqual(['glyph ' + hooked, 'glyph 貝', 'glyph 貝'])
      expect([...draw.missingGlyphs]).toEqual([])

      const glyph = partOf(record.G)
      expect(glyph.box).toEqual(base.box)
      expect(glyph.contours.slice(0, -1)).toEqual(blade.contours.slice(0, -1))
      const ink = rings(glyph.contours, glyph.contours.map(c => c.light))
      const original = rings(base.contours, base.contours.map(c => c.light))
      const leftStroke = [280, 745, 620, 880]
      expect(fill(ink, 128, leftStroke)).toEqual(fill(original, 128, leftStroke))

      // The shoulder reaches the outer sixth of the rim. Sample through
      // the turn at one pixel per font unit, even in the compressed stack.
      for (const top of [solo[0], joined[0]]) {
        const drawn = drawnContours(top)
        const [left, , right] = pointsBox(drawn[0])
        const shoulder = pointsBox(drawn.at(-1))[2]
        expect(shoulder).toBeGreaterThan(right - (right - left) / 6)
        expect(shoulder).toBeLessThan(right)

        const x = fontStyle === 'fangsong' ? 685 : 632
        const box = mapped([x - 1, 470, x + 1, 770], top.source, top.target)
        const slice = fill(rings(top.part.contours, drawn), 300, box)
        const column = slice.filter((_, i) => i % 300 === 150)
        const gaps = column.join('').split(/1+/).slice(1, -1)
        expect(gaps).toHaveLength(2)
        const [counter, clearance] = gaps
        expect(clearance.length).toBeGreaterThan(10)
        expect(clearance.length).toBeLessThan(30)
        expect(counter.length).toBeGreaterThan(clearance.length)
      }
    }
  })
}

test('unknown outlines fit 勹 and 貝 into a single 負󠄂 before layout', () => {
  const cap = character('勹', [[100, 200, 230, 800], [230, 550, 700, 610], [630, 200, 700, 550], [440, 200, 630, 270]])
  const fontStyle = 'unknown'
  expect(designedSources(['⿱', hooked, ['⿰', '貝', '貝']], fontStyle)).toEqual(expect.arrayContaining(['負', '勹', '貝']))
  for (const separate of [false, true]) {
    const draw = new Composer(fuStore({ 勹: cap }), { fontStyle, separate })
    expect(draw.compose(hooked).map(p => p.origin)).toEqual(['glyph ' + hooked])
    expect(draw.compose(hookedStack).map(p => p.origin)).toEqual(['glyph ' + hooked, 'glyph 貝', 'glyph 貝'])
    expect([...draw.missingGlyphs]).toEqual([])
    const glyph = draw.glyph(hooked)
    expect(glyph.box).toEqual(fu.G.b)
    expect(glyph.contours).toHaveLength(shell.G.p.length + cap.G.p.length)
    const boxes = glyph.contours.map(c => pointsBox(c.light))
    expect(union(boxes.slice(shell.G.p.length))[1]).toBeGreaterThan(union(boxes.slice(0, shell.G.p.length))[3])
  }
})

test('unknown outlines fit 刀 and 貝 as one glyph and only explicit 賏 counts as missing', () => {
  const blade = character('刀', [[200, 500, 800, 580], [450, 100, 530, 580]])
  const draw = new Composer(fuStore({ 刀: blade }), { fontStyle: 'fangsong' })
  expect(draw.compose(stack).map(p => p.origin)).toEqual(['glyph ' + variant, 'glyph 貝', 'glyph 貝'])
  expect(draw.glyph(variant).box).toEqual(fu.G.b)
  expect([...draw.missingGlyphs]).toEqual([])
  draw.compose('賏')
  expect([...draw.missingGlyphs]).toEqual(['賏'])
})

test('a description the font draws as a variation sequence is that sequence, where the export holds it', () => {
  const zhe = {
    木: character('木', [[100, -60, 900, 0], [470, -80, 530, 820]]),
    者: character('者', plain),
    丶: character('丶', [[400, 400, 500, 500]]),
    ['者' + SELECTOR]: character('者', crossed),
  }
  const store = held => ({ manifest: { constants, spelled: [] }, layout: null,
    rec: key => (held || key !== '者' + SELECTOR ? zhe[key] : null) ?? null, hosts: () => [], places: () => [] })
  const origins = (held, options = {}) => new Composer(store(held), options).compose('⿰木⿻者丶').map(part => part.origin)
  expect(origins(true)).toContain('glyph 者' + SELECTOR)
  expect(origins(false)).not.toContain('glyph 者' + SELECTOR)
  // A separated drawing keeps one part for each written leaf.
  expect(origins(true, { separate: true })).not.toContain('glyph 者' + SELECTOR)
  expect(origins(true, { exclude: ['者' + SELECTOR] })).not.toContain('glyph 者' + SELECTOR)
})
