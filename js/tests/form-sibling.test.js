import { describe, expect, it } from 'bun:test'
import { Composer, clearUpward, collision, noMoreCrossing } from '../src/compose.js'
import { makePart, placed } from '../src/geometry.js'
import constants from '../src/constants.json' with { type: 'json' }

const rect = ([x0, y0, x1, y1]) => {
  const light = Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1])
  return {
    ops: [
      ['M', 1],
      ['L', 1],
      ['L', 1],
      ['L', 1]
    ],
    light,
    heavy: light.slice(),
    width: null
  }
}
const part = (boxes) => makePart(boxes.map(rect))

// In em units, y up: two legs come down into the lower box; the part there keeps its bar between
// them and its feet below them, while the form's bar spans its box.
const LEGS = [
  [0, 150, 100, 880],
  [900, 150, 1000, 880]
]
const BASE = [
  [300, 300, 700, 400],
  [0, -120, 1000, -20]
]
const FORM = [
  [0, 300, 1000, 400],
  [450, -120, 550, 300]
]

describe('a positional form in the room of the part it stands for', () => {
  it('narrows until it crosses its neighbours no more than that part', () => {
    const legs = part(LEGS),
      base = part(BASE),
      form = part(FORM)
    const [x0, y0, x1, y1] = noMoreCrossing(
      form,
      placed(base, base.box, base.box, 0, ''),
      [placed(legs, legs.box, legs.box, 0, '')],
      0,
      0.05,
      128,
      constants.STRETCH
    )
    expect([y0, y1]).toEqual([-120, 400])
    expect(x0).toBeGreaterThanOrEqual(100)
    expect(x0).toBeLessThanOrEqual(150)
    expect(x0 + x1).toBeCloseTo(1000)
  })

  it('stands clear of the legs above it, in its own glyph where the cut is too flat', () => {
    const legs = [
      [0, 150, 240, 880],
      [760, 150, 1000, 880]
    ]
    const flat = part([
      [0, 130, 1000, 180],
      [450, -120, 550, 130]
    ])
    const glyph = part([
      [0, 480, 1000, 580],
      [450, -120, 550, 880]
    ])
    const face = { C: constants, staticFace: true, excluded: () => false, own: () => true, glyph: () => glyph, ink: () => 1, stoodClear: Composer.prototype.stoodClear }
    const drawn = (child, boxes) => {
      const top = part(boxes)
      const groups = [[placed(top, top.box, top.box, 0, '')], [placed(flat, flat.box, flat.box, 0, 'host X')]]
      Composer.prototype.clearOfLegs.call(face, '⿱', ['其', child], groups)
      return groups[1][0]
    }
    const foot = drawn('朩', legs)
    expect(foot.origin).toBe('glyph 朩')
    expect(foot.target[0]).toBeGreaterThan(240)
    expect(foot.target[2]).toBeLessThan(760)
    // A glyph borrowed from another face does not take the cut's place.
    face.own = () => false
    expect(drawn('朩', legs).origin).toBe('host X')
    face.own = () => true
    // Another part, and a touch at the stem, are left as laid out.
    expect(drawn('口', legs).target).toEqual(flat.box)
    expect(drawn('朩', [...legs, [480, 160, 520, 880]]).target).toEqual(flat.box)
  })

  // 棊 writes 木 under 其; ⿱其朩 keeps 棊's 其 where it stands and puts 朩 in 木's room.
  const glyph = part([...LEGS, ...BASE])
  const entry = (i, ok, k, b) => ({
    h: '棊',
    op: '⿱',
    d: 0,
    i,
    j: 1,
    ok: [ok],
    k,
    b,
    fr: [0, -120, 1000, 880],
    r: 0,
    v: 1
  })
  const lists = {
    'T\t其': [entry(0, '木', [0, 1], [0, 150, 1000, 880])],
    'B\t木': [entry(1, '其', [2, 3], [0, -120, 1000, 400])]
  }
  const composerWith = (seen = 0) => {
    const composer = new Composer(
      {
        manifest: { constants, spelled: [], style: 'sans' },
        layout: {},
        places: () => [],
        rec: (key) => (key === '朩' ? { u: { B: [[0, 0, 0, 0], [0, 0, 0, 0], seen] } } : null),
        hosts: (key, at) => lists[`${at}\t${key}`] ?? []
      },
      { fontStyle: 'sans' }
    )
    composer.glyph = (ch) => (ch === '棊' ? glyph : null)
    composer.bySequence = (key) => (key === '⿱其木' ? '棊' : null)
    composer.own = () => true
    composer.host = () => ({ record: { h: '朩' }, piece: part(FORM) })
    return composer
  }

  it('is drawn in the room the character writing its base gives that base', () => {
    const [qi, zhu] = composerWith().formSibling('⿱', ['其', '朩'], composerWith().face, true)
    expect(qi.origin).toBe('teacher 棊')
    expect(qi.target).toEqual([0, 150, 1000, 880])
    expect(zhu.origin).toBe('host 朩')
    expect([zhu.target[1], zhu.target[3]]).toEqual([-120, 400])
    expect(zhu.target[0]).toBeGreaterThanOrEqual(100)
    expect(zhu.target[2]).toBeLessThanOrEqual(900)
  })

  it('narrows no other form for the legs above it', () => {
    const composer = composerWith()
    composer.stoodClear = () => { throw new Error('㣺 has no bar to keep clear') }
    composer.formBases = () => ['木']
    const [, heart] = composer.formSibling('⿱', ['其', '㣺'], composer.face, true)
    expect([heart.target[1], heart.target[3]]).toEqual([-120, 400])
  })

  it('takes an operand that is itself a sequence by its key', () => {
    lists['T\t⿰丬夕'] = [entry(0, '木', [0, 1], [0, 150, 1000, 880])]
    const composer = composerWith()
    composer.bySequence = (key) => (key === '⿱⿰丬夕木' ? '棊' : null)
    const [top] = composer.formSibling('⿱', [['⿰', '丬', '夕'], '朩'], composer.face, true)
    expect(top.origin).toBe('teacher 棊')
  })

  it('is left to the learned layout where it has seen the form there', () => {
    const composer = composerWith(constants.FORM_LEARNED ?? 3)
    expect(composer.formSibling('⿱', ['其', '朩'], composer.face, true)).toBeNull()
  })

  it('stands for its base where the layout has hardly seen it there', () => {
    expect(composerWith().formBases('⿱', 1, '朩')).toEqual(['木'])
    expect(composerWith().formBases('⿱', 0, '朩')).toEqual([])
    expect(composerWith().formBases('⿺', 0, '朩')).toEqual(['𣎳', '木'])
    expect(composerWith().formBases('⿺', 1, '朩')).toEqual([])
    expect(composerWith(constants.FORM_LEARNED ?? 3).formBases('⿱', 1, '朩')).toEqual([])
    expect(composerWith().formBases('⿱', 0, '\uFA5D')).toEqual([])
  })

  it('proxies a compound written with a rare positional form to its base character', () => {
    const composer = composerWith()
    composer.bySequence = (key) => (key === '⿺木丶' ? '术' : key === '⿱其木' ? '棊' : null)
    expect(composer.formProxy(['⿺', '朩', '丶'])).toBe('朩')
    expect(composer.formProxy(['⿱', '其', '朩'])).toBe('棊')
    expect(composer.formProxy(['⿺', '木', '丶'])).toBeNull()
  })

  it('lifts an enclosed upper-right dot clear of a higher outer bar without dropping below it', () => {
    const outer = part([
      [80, 600, 920, 660],
      [460, 0, 540, 840]
    ])
    const dot = part([[620, 630, 820, 790]])
    const region = [0, 0, 1000, 840]
    const outerGroup = [placed(outer, outer.box, outer.box, 0, '')]
    const dotGroup = [placed(dot, dot.box, dot.box, 0, '')]
    clearUpward(outerGroup, dotGroup, region, 75)
    expect(dotGroup[0].target[1]).toBeGreaterThan(660)
    expect(dotGroup[0].target[3]).toBeLessThanOrEqual(region[3] + 2)
    expect(collision(outerGroup, dotGroup, region, 96)).toBe(0)
  })

  it('draws ⿺朩丶 with 术 as its teacher and clears the dot above 朩', () => {
    const shuGlyph = part([
      [60, 520, 940, 580],
      [460, -80, 540, 840],
      [610, 620, 830, 810]
    ])
    const zhuGlyph = part([
      [60, 590, 940, 650],
      [460, -80, 540, 840]
    ])
    const shuEntry = (i, ok, k, b) => ({
      h: '术',
      op: '⿺',
      d: 0,
      i,
      j: 1,
      ok: [ok],
      k,
      b,
      fr: [60, -80, 940, 840],
      r: 0,
      v: 1
    })
    const shuLists = {
      '⿺0\t木': [shuEntry(0, '丶', [0, 1], [60, -80, 940, 840])],
      '⿺1\t丶': [shuEntry(1, '木', [2], [610, 620, 830, 810])]
    }
    const composer = new Composer(
      {
        manifest: { constants, spelled: [], style: 'sans', stem: [[75, 75], [75, 75]] },
        layout: {},
        places: () => [],
        rec: () => null,
        hosts: (key, at) => shuLists[`${at}\t${key}`] ?? []
      },
      { fontStyle: 'sans' }
    )
    composer.glyph = (ch) => (ch === '术' ? shuGlyph : ch === '朩' ? zhuGlyph : null)
    composer.bySequence = (key) => (key === '⿺木丶' ? '术' : null)
    composer.own = () => true
    composer.host = () => null
    const parts = composer.formSibling('⿺', ['朩', '丶'], composer.face, true)
    expect(parts).not.toBeNull()
    expect(parts[0].origin).toBe('glyph 朩')
    expect(parts[1].origin).toBe('teacher 术')
    expect(parts[1].target[1]).toBeGreaterThan(650)
    expect(collision([parts[0]], [parts[1]], [60, -80, 940, 840], 96)).toBe(0)

    // When 朩 has no bare glyph and decomposes into multiple pieces, all of its pieces stay on operand 0.
    composer.glyph = (ch) => (ch === '术' ? shuGlyph : null)
    const pA = placed(part([[60, 590, 940, 650]]), [60, 590, 940, 650], [60, 590, 940, 650], 0, 'glyph 十')
    const pB = placed(part([[460, -80, 540, 840]]), [460, -80, 540, 840], [460, -80, 540, 840], 0, 'glyph 八')
    composer.node = () => [pA, pB]
    const decomposed = composer.formSibling('⿺', ['朩', '丶'], composer.face, true)
    expect(decomposed).toHaveLength(3)
    expect(decomposed.map((p) => p.branch)).toEqual([[0], [0], [1]])
  })

  it('refuses to collapse ⿰氵朮 to 沭 when 沭 draws 2-contour 术 instead of 4-contour 朮', () => {
    const zhu4 = part([[100, 500, 900, 560], [120, 0, 300, 450], [650, 0, 900, 450], [620, 620, 760, 760]])
    const shu2 = part([[100, 0, 900, 800], [620, 620, 760, 760]])
    const water3 = [[40, 650, 220, 780], [30, 400, 200, 520], [50, 50, 210, 300]]
    const shuGlyphAsWood = part([...water3, [320, 0, 940, 800], [650, 620, 790, 760]])
    const shuGlyphAsZhu = part([...water3, [320, 500, 940, 560], [340, 0, 480, 450], [720, 0, 940, 450], [650, 620, 790, 760]])
    const composer = composerWith()
    composer.glyph = (ch) => (ch === '朮' ? zhu4 : ch === '术' ? shu2 : ch === '沭' ? shuGlyphAsWood : null)
    expect(composer.shuGlyph(['⿰', '氵', '朮'], '沭')).toBeNull()
    expect(composer.shuGlyph(['⿰', '氵', ['⿺', '𣎳', '丶']], '沭')).toBeNull()
    composer.glyph = (ch) => (ch === '朮' ? zhu4 : ch === '术' ? shu2 : ch === '沭' ? shuGlyphAsZhu : null)
    expect(composer.shuGlyph(['⿰', '氵', '朮'], '沭')).toBe('沭')
  })
})
