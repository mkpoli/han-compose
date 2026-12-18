import { describe, expect, it } from 'bun:test'
import { Composer, noMoreCrossing } from '../src/compose.js'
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
    expect(composerWith(constants.FORM_LEARNED ?? 3).formBases('⿱', 1, '朩')).toEqual([])
    expect(composerWith().formBases('⿱', 0, '\uFA5D')).toEqual([])
  })
})
