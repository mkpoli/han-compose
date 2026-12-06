import { describe, expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }

function rectContours(x0, y0, x1, y1, n = 6) {
  const pts = [x0, y0, x1, y0, x1, y1, x0, y1]
  const raw = new Int16Array(pts.map(v => Math.round(v * 4)))
  const b64 = Buffer.from(raw.buffer).toString('base64')
  const zero = Buffer.from(new Int16Array(pts.length).buffer).toString('base64')
  return Array.from({ length: n }, () => ['MLLL', b64, zero])
}

function makeStore({ records = {}, hostMap = {} }) {
  return {
    manifest: { style: 'fangsong', constants, em: 1000, ascent: 880, quant: 4, weighted: false },
    rec: ch => records[ch] ?? null,
    bySequence: () => null,
    hosts: (written, place) => hostMap[`${place}:${written}`] ?? [],
    places: name => Object.keys(hostMap).filter(k => k.endsWith(`:${name}`)).map(k => k.split(':')[0]),
    forms: () => [],
    variant: () => null,
    rooms: () => ({}),
    missing: new Set(),
  }
}

function hostEntry(h, op, ok, box, count = 6, { v = 1, j = 1, wh = 1, r = 0, i } = {}) {
  return { h, op, ...(i != null ? { i } : {}), ok, d: 0, r, si: 100, v, j, wh, b: box, p: rectContours(...box, count) }
}

describe('empty-slot non-sided facing reuse', () => {
  test('borrows native R cut when L has zero usable cuts (empty, excluded, or uncut)', () => {
    const store = makeStore({
      records: {
        惠: { G: { b: [0, 0, 1000, 1000], p: rectContours(0, 0, 1000, 1000, 6) }, ink: 100, v: 1 },
        穗: { ink: 100, v: 1 },
        𬺡: { ink: 100, v: 1 },
        𮋍: { ink: 100, v: 1 },
      },
      hostMap: {
        'L:惠': [
          hostEntry('𬺡', '⿰', ['龠'], [50, 0, 450, 800], 6),
          { h: '𮋍', op: '⿰', ok: ['羽'], d: 0, si: 100, v: 1, j: 1, wh: 1 }, // uncut
        ],
        'R:惠': [hostEntry('穗', '⿰', ['禾'], [450, 0, 900, 850], 7)],
      },
    })
    const c = new Composer(store, { exclude: ['𬺡'], fontStyle: 'fangsong' })
    const res = c.ranked('⿰', 0, '惠', ['龠'], [50, 0, 450, 850], true)
    expect(res.map(r => r[1].record.h)).toEqual(['穗'])
  })

  test('borrows native B cut when T is empty', () => {
    const store = makeStore({
      records: {
        惠: { G: { b: [0, 0, 1000, 1000], p: rectContours(0, 0, 1000, 1000, 6) }, ink: 100, v: 1 },
        蕙: { ink: 100, v: 1 },
      },
      hostMap: {
        'B:惠': [hostEntry('蕙', '⿱', ['艹'], [100, 0, 900, 450], 6)],
      },
    })
    const c = new Composer(store, { fontStyle: 'sans' })
    const res = c.ranked('⿱', 0, '惠', ['心'], [100, 400, 900, 850], true)
    expect(res.map(r => r[1].record.h)).toEqual(['蕙'])
  })

  test('never borrows from SIDED_PLACES (L -> R or T -> B) when target slot is empty', () => {
    const store = makeStore({
      records: {
        木: { G: { b: [0, 0, 1000, 1000], p: rectContours(0, 0, 1000, 1000, 4) }, ink: 100, v: 1 },
        林: { ink: 100, v: 1 },
      },
      hostMap: {
        'L:木': [hostEntry('林', '⿰', ['木'], [50, 0, 450, 850], 4)],
        'T:木': [hostEntry('杏', '⿱', ['口'], [100, 400, 900, 850], 4)],
      },
    })
    const c = new Composer(store, { fontStyle: 'sans' })
    expect(c.ranked('⿰', 1, '木', ['甲'], [500, 0, 900, 850], true)).toEqual([])
    expect(c.ranked('⿱', 1, '木', ['甲'], [100, 0, 900, 450], true)).toEqual([])
  })

  test('prefers positional alternatives in the same slot over empty-slot facing rescue', () => {
    const store = makeStore({
      records: {
        人: { G: { b: [0, 0, 1000, 1000], p: rectContours(0, 0, 1000, 1000, 2) }, a: { L: ['亻'] }, ink: 100, v: 1 },
        亻: { G: { b: [0, 0, 400, 800], p: rectContours(0, 0, 400, 800, 2) }, ink: 100, v: 1 },
        休: { ink: 100, v: 1 },
        仙: { ink: 100, v: 1 },
      },
      hostMap: {
        'L:亻': [hostEntry('休', '⿰', ['木'], [50, 0, 350, 850], 2)],
        'R:人': [hostEntry('仙', '⿰', ['亻'], [450, 0, 900, 850], 2)],
      },
    })
    const c = new Composer(store, { fontStyle: 'sans' })
    const res = c.ranked('⿰', 0, '人', ['木'], [50, 0, 350, 850], true)
    expect(res.map(r => r[1].record.h)).toEqual(['休'])
  })

  test('rejects borrowed cuts that exceed STRETCH or lose strokes', () => {
    const store = makeStore({
      records: {
        惠: { G: { b: [0, 0, 1000, 1000], p: rectContours(0, 0, 1000, 1000, 6) }, ink: 100, v: 1 },
        平: { ink: 100, v: 1 },
        缺: { ink: 100, v: 1 },
      },
      hostMap: {
        'R:惠': [
          hostEntry('平', '⿰', ['禾'], [0, 0, 800, 200], 6), // flat -> stretch > 1.6 in tall slot
          hostEntry('缺', '⿰', ['禾'], [450, 0, 900, 850], 3), // < 0.75 * 6
        ],
      },
    })
    const c = new Composer(store, { fontStyle: 'sans' })
    expect(c.ranked('⿰', 0, '惠', ['龠'], [50, 0, 350, 850], true)).toEqual([])
  })

  test('squeezed sequence-less string leaf falls back to non-sided instance (and keeps standalone at root)', () => {
    const store = makeStore({
      records: {
        惠: { G: { b: [0, 0, 1000, 1000], p: rectContours(0, 0, 1000, 1000, 6) }, ink: 100, v: 1 },
        穗: { ink: 100, v: 1 },
      },
      hostMap: {
        'R:惠': [hostEntry('穗', '⿰', ['禾'], [450, 0, 900, 850], 7)],
      },
    })
    const c = new Composer(store, { fontStyle: 'fangsong' })
    const nested = c.node('惠', [50, 0, 450, 850], false)
    expect(nested).toHaveLength(1)
    expect(nested[0].origin).toBe('instance 穗')
    expect(nested[0].target).toEqual([50, 0, 450, 850])

    const atRoot = c.node('惠', [50, 0, 450, 850], true)
    expect(atRoot[0].origin).toBe('glyph 惠')
  })

  test('skips opposite-slot HOST_SNAP and ranks cleaner non-sided enclosure cut (⿺1) first', () => {
    const store = makeStore({
      records: {
        㒸: { G: { b: [70, -95, 976, 813], p: rectContours(70, -95, 976, 813, 2), v: 1 }, ink: 100, v: 1 },
        䃍: { ink: 100, v: 1 },
        鐩: { ink: 100, v: 1 },
      },
      hostMap: {
        'R:㒸': [hostEntry('䃍', '⿰', ['石'], [335, -86, 985, 800], 2, { v: 1, j: 1, wh: 1, i: 1 })],
        '⿺1:㒸': [hostEntry('鐩', '⿺', ['辶'], [568, 38, 946, 793], 2, { v: 1, j: 0, wh: 0, i: 1 })],
      },
    })
    const c = new Composer(store, { fontStyle: 'pen-writing' })
    const res = c.ranked('⿰', 0, '㒸', ['龠'], [45, -78, 448, 774], true)
    expect(res.map(r => r[1].record.h)).toEqual(['鐩', '䃍'])
  })

  test('does not HOST_SNAP opposite-slot borrowed cuts (R -> L) to the donor vertical bounds', () => {
    const store = makeStore({
      records: {
        率: { G: { b: [65, -81, 950, 806], p: rectContours(65, -81, 950, 806, 7), v: 1 }, ink: 100, v: 1 },
        遺: { G: { b: [65, -81, 950, 806], p: rectContours(65, -81, 950, 806, 10), v: 1 }, ink: 100, v: 1 },
        膟: { ink: 100, v: 1 },
        𨯯: { ink: 100, v: 1 },
      },
      hostMap: {
        'R:率': [hostEntry('膟', '⿰', ['月'], [366, -100, 952, 813], 7, { v: 1, j: 1, wh: 1, i: 1 })],
        'R:遺': [hostEntry('𨯯', '⿰', ['金'], [363, -69, 982, 793], 10, { v: 1, j: 1, wh: 1, i: 1 })],
      },
    })
    const c = new Composer(store, { fontStyle: 'pen-writing' })
    c.learnedBoxes = () => [[55, -87, 452, 795], [460, -69, 982, 793]]
    const out = c.learned('⿰', ['率', '遺'], null)
    expect(out).not.toBeNull()
    expect(out[0].target[1]).toBe(-87)
    expect(out[0].target[3]).toBe(795)
  })

  test('does not snap cross-axis host coordinates into an orthogonal linear layout', () => {
    const store = makeStore({
      records: {
        惠: { G: { b: [0, 0, 1000, 1000], p: rectContours(0, 0, 1000, 1000, 6) }, ink: 100, v: 1 },
        心: { G: { b: [100, 0, 900, 300], p: rectContours(100, 0, 900, 300, 4) }, ink: 100, v: 1 },
        穗: { ink: 100, v: 1 },
        慈: { ink: 100, v: 1 },
      },
      hostMap: {
        'R:惠': [hostEntry('穗', '⿰', ['禾'], [400, 0, 950, 500], 6, { v: 1, j: 1, wh: 1 })],
        'B:心': [hostEntry('慈', '⿱', ['兹'], [100, 0, 900, 280], 4, { v: 1, j: 1, wh: 1 })],
      },
    })
    const c = new Composer(store, { fontStyle: 'regular' })
    c.learnedBoxes = () => [[100, 300, 900, 800], [100, 0, 900, 280]]
    const out = c.learned('⿱', ['惠', '心'], null)
    expect(out).not.toBeNull()
    expect(out[0].target[0]).toBe(100)
    expect(out[0].target[2]).toBe(900)
  })
})
