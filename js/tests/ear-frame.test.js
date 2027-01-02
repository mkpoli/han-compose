import { expect, it } from 'bun:test'
import { POCKET_FLOOR, POCKET_FLOOR_FLAT, earPocket } from '../src/ear-frame.js'
import { compose, createSource } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const box = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1]
const syntheticEar = tiY0 => {
  const barLow = Math.max(270, tiY0 + 110)
  const barHigh = Math.max(490, (barLow + 705) / 2)
  return [
    box(65, 705, 938, 780),
    box(255, barHigh, 735, barHigh + 70),
    box(255, barLow, 735, barLow + 70),
    box(50, tiY0, 950, tiY0 + 75),
    box(220, tiY0 + 40, 300, 730),
    box(700, -80, 780, 730),
  ]
}

it('lifts a low ㇀ and opens a clean lower-left pocket', () => {
  const pocket = earPocket(syntheticEar(24))
  expect(pocket).not.toBeNull()
  expect(pocket.lifted).toBe(true)
  expect(pocket.move(740, -80)[1]).toBeCloseTo(0, 5)
  expect(pocket.move(500, 780)[1]).toBeCloseTo(0, 5)
  const liftedTi = 24 + pocket.move(300, 24)[1]
  expect((liftedTi - (-80)) / 860).toBeCloseTo(POCKET_FLOOR, 5)
  const [rx0, ry0, rx1, ry1] = pocket.room
  expect(rx0).toBeGreaterThanOrEqual(50)
  expect(rx1).toBeLessThan(700)
  expect(ry0).toBeCloseTo(-80 + 0.04 * 860, 5)
  expect(ry1).toBeLessThan(liftedTi)
  expect(ry1 - ry0).toBeGreaterThan(0.30 * 860)
})

it('uses a gentler floor for flat 一 while lifting higher for full held parts', () => {
  const low = earPocket(syntheticEar(24), POCKET_FLOOR_FLAT)
  expect(low).not.toBeNull()
  expect(low.lifted).toBe(true)
  const liftedTi = 24 + low.move(300, 24)[1]
  expect((liftedTi - (-80)) / 860).toBeCloseTo(POCKET_FLOOR_FLAT, 5)
  const natural = earPocket(syntheticEar(180), POCKET_FLOOR_FLAT)
  expect(natural).not.toBeNull()
  expect(natural.lifted).toBe(false)
  const full = earPocket(syntheticEar(160), POCKET_FLOOR)
  expect(full).not.toBeNull()
  expect(full.lifted).toBe(true)
})

it('leaves an already-high ㇀ unmoved and still returns the pocket', () => {
  const pocket = earPocket(syntheticEar(320))
  expect(pocket).not.toBeNull()
  expect(pocket.lifted).toBe(false)
  expect(pocket.move(300, 320)).toEqual([0, 0])
  const [rx0, ry0, rx1, ry1] = pocket.room
  expect(rx0).toBeGreaterThanOrEqual(50)
  expect(rx1).toBeLessThan(700)
  expect(ry1).toBeLessThan(320)
  expect(ry1 - ry0).toBeGreaterThan(0.30 * 860)
})

it('returns null for non-ear geometry', () => {
  expect(earPocket([])).toBeNull()
  expect(earPocket([box(50, 0, 130, 800), box(870, 0, 950, 800), box(50, 720, 950, 800)])).toBeNull()
})

const earSource = () => {
  const er = character('耳', [
    [65, 705, 938, 780],
    [255, 490, 735, 560],
    [255, 270, 735, 340],
    [50, 24, 950, 99],
    [220, 64, 300, 730],
    [700, -80, 780, 730],
  ])
  const yi = character('一', [[50, 380, 950, 460]])
  const wang = character('王', [[120, 680, 880, 760], [180, 360, 820, 440], [80, 40, 920, 120], [460, 80, 540, 720]])
  const map = { ...files, ...shards('g', Object.entries({ ...records, 耳: er, 一: yi, 王: wang })) }
  return createSource(async name => map[name] === undefined ? null : new Blob([map[name]]).arrayBuffer())
}

const reach = d => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [+m[1], +m[2]])

it('seats 一 and 王 cleanly in the lower-left pocket of ⿹耳X', async () => {
  const source = earSource()
  for (const seq of ['⿹耳一', '⿹耳王']) {
    const { parts } = await compose(source, seq, { fontStyle: 'fangsong' })
    expect(parts).toHaveLength(2)
    const earPts = reach(parts[0].d), heldPts = reach(parts[1].d)
    const heldTop = Math.min(...heldPts.map(p => p[1]))
    const heldRight = Math.max(...heldPts.map(p => p[0]))
    const earLeftOfStem = earPts.filter(p => p[0] < heldRight)
    // In SVG y-down coordinates, every part of 耳 left of the descending stem sits above the held part.
    expect(Math.max(...earLeftOfStem.map(p => p[1]))).toBeLessThan(heldTop)
  }
})

it('tilts native 一 gently upward in ⿹耳一 without losing native stroke origin', async () => {
  const er = character('耳', [
    [65, 705, 938, 780],
    [255, 490, 735, 560],
    [255, 270, 735, 340],
    [50, 24, 950, 99],
    [220, 64, 300, 730],
    [700, -80, 780, 730],
  ])
  const yi = character('一', [[50, 380, 950, 460]])
  const map = { ...files, ...shards('g', Object.entries({ ...records, 耳: er, 一: yi })) }
  const source = createSource(async name => map[name] === undefined ? null : new Blob([map[name]]).arrayBuffer())
  const drawn = await compose(source, '⿹耳一', { fontStyle: 'fangsong' })
  expect(drawn.origins).toContain('glyph 一')
  const pts = reach(drawn.parts[1].d)
  const leftY = Math.min(...pts.filter(p => p[0] < 350).map(p => p[1]))
  const rightY = Math.min(...pts.filter(p => p[0] > 450).map(p => p[1]))
  // In SVG y-down coordinates, the right end rises gently higher (smaller y) than the left end.
  expect(rightY).toBeLessThan(leftY)
})

it('prefers native left-radical 耳 and 王 host cuts (with rising 提) when available and respects exclude', async () => {
  const erBoxes = [
    [65, 705, 938, 780],
    [255, 490, 735, 560],
    [255, 270, 735, 340],
    [50, 120, 820, 210],
    [220, 150, 300, 730],
    [700, -80, 780, 730],
  ]
  const wangBoxes = [[120, 680, 880, 760], [180, 380, 820, 460], [80, 80, 920, 160], [460, 120, 540, 720]]
  const er = character('耳', erBoxes)
  const host = character('職', erBoxes)
  const wang = character('王', wangBoxes)
  const wangHost = character('理', wangBoxes)
  const yi = character('一', [[50, 380, 950, 460]])
  const hostEntry = { h: '職', r: 0, v: 1, d: 0, c: { k: [0, 1, 2, 3, 4, 5], b: [50, -80, 938, 780] } }
  const wangEntry = { h: '理', r: 0, v: 1, d: 0, c: { k: [0, 1, 2, 3], b: [80, 80, 920, 760] } }
  const map = {
    ...files,
    ...shards('g', Object.entries({ ...records, 耳: er, 職: host, 王: wang, 理: wangHost, 一: yi })),
    ...shards('p', [['L\t耳', [hostEntry]], ['L\t王', [wangEntry]]]),
  }
  const source = createSource(async name => map[name] === undefined ? null : new Blob([map[name]]).arrayBuffer())
  const drawn = await compose(source, '⿹耳一', { fontStyle: 'sans' })
  expect(drawn.origins).toEqual(['host 職', 'glyph 一'])
  const drawnWang = await compose(source, '⿹耳王', { fontStyle: 'sans' })
  expect(drawnWang.origins).toEqual(['host 職', 'host 理'])
  const excluded = await compose(source, '⿹耳一', { fontStyle: 'sans', exclude: ['職'] })
  expect(excluded.origins).toEqual(['glyph 耳', 'glyph 一'])
})

it('skips missing host shards to try the next L-host', async () => {
  const erBoxes = [
    [65, 705, 938, 780],
    [255, 490, 735, 560],
    [255, 270, 735, 340],
    [50, 120, 820, 210],
    [220, 150, 300, 730],
    [700, -80, 780, 730],
  ]
  const er = character('耳', erBoxes)
  const fallbackHost = character('聯', erBoxes)
  const yi = character('一', [[50, 380, 950, 460]])
  const missingEntry = { h: '職', r: 0, v: 1, d: 0, c: { k: [0, 1, 2, 3, 4, 5], b: [50, -80, 938, 780] } }
  const validEntry = { h: '聯', r: 1, v: 1, d: 0, c: { k: [0, 1, 2, 3, 4, 5], b: [50, -80, 938, 780] } }
  const map = {
    ...files,
    ...shards('g', Object.entries({ ...records, 耳: er, 聯: fallbackHost, 一: yi })),
    ...shards('p', [['L\t耳', [missingEntry, validEntry]]]),
  }
  const source = createSource(async name => map[name] === undefined ? null : new Blob([map[name]]).arrayBuffer())
  const drawn = await compose(source, '⿹耳一', { fontStyle: 'serif' })
  // 職 shard is absent so 聯 is chosen; foreign ㇀ (v: 0) is rejected so native 一 stays.
  expect(drawn.origins).toEqual(['host 聯', 'glyph 一'])
})

it('takes the lift from all three counters without thinning the four strokes', () => {
  for (const floor of [POCKET_FLOOR, POCKET_FLOOR_FLAT]) {
    const pocket = earPocket(syntheticEar(24), floor)
    const y = v => v + pocket.move(500, v)[1]
    const bars = [[24, 99], [270, 340], [490, 560], [705, 780]]
    for (const [lo, hi] of bars) expect(y(hi) - y(lo)).toBeCloseTo(hi - lo, 5)
    for (const [i, [lo]] of bars.slice(1).entries()) expect(y(lo)).toBeGreaterThan(y(bars[i][1]))
  }
})

it('spreads wide radicals between the uprights, anchoring their outside ends', () => {
  const pocket = earPocket(syntheticEar(24), POCKET_FLOOR, 2)
  const x = v => v + pocket.move(v, 430)[0]
  expect(x(50)).toBeCloseTo(50)
  expect(x(950)).toBeCloseTo(950)
  expect(x(700) - x(300)).toBeGreaterThan(400)
  expect(x(780) - x(700)).toBeCloseTo(x(300) - x(220))
  expect(pocket.room[2]).toBeLessThan(x(700))
})

it('declines a lift if the three counters cannot be measured or are too tight', () => {
  const missing = syntheticEar(24)
  missing.splice(1, 1)
  expect(earPocket(missing)).toBeNull()
  expect(earPocket(syntheticEar(24), 0.65)).toBeNull()
})

it('preserves the thickness at the high end of a rising stroke', () => {
  const rings = syntheticEar(24)
  rings[3] = [50, 24, 950, 144, 950, 219, 50, 99]
  const { move } = earPocket(rings)
  for (const [x, y] of [[50, 24], [500, 84], [950, 144]]) {
    expect(move(x, y + 75)[1]).toBeCloseTo(move(x, y)[1], 4)
  }
})

it('passes over a complete host cut with no usable opening', async () => {
  const valid = [[65,705,938,780], [255,490,735,560], [255,270,735,340], [50,120,820,210], [220,150,300,730], [700,-80,780,730]]
  const blocked = [...valid.slice(0, 5), [50,-80,780,730]]
  const entry = h => ({ h, r: 0, v: 1, d: 0, c: { k: [0,1,2,3,4,5], b: [50,-80,938,780] } })
  const glyphs = { ...records, 耳: character('耳', valid), 職: character('職', blocked), 聯: character('聯', valid),
    一: character('一', [[50,380,950,460]]) }
  const map = { ...files, ...shards('g', Object.entries(glyphs)), ...shards('p', [['L\t耳', [entry('職'),entry('聯')]]]) }
  const source = createSource(async name => map[name] === undefined ? null : new Blob([map[name]]).arrayBuffer())
  const drawn = await compose(source, '⿹耳一', { fontStyle: 'sans' })
  expect(drawn.origins).toEqual(['host 聯', 'glyph 一'])
})
