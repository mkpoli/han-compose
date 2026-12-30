import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { mapped, placed } from '../src/geometry.js'

const ring = (x0, y0, x1, y1) => ({ ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]],
  light: Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1), heavy: Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1) })
const EM = [0, 0, 1000, 1000]
const part = (...contours) => ({ contours, box: EM })
const bar = ring(0, 700, 1000, 760), sweep = ring(0, 0, 200, 1000)
const corner = part(bar, sweep), whole = part(bar, sweep, ring(400, 0, 900, 500))
const composer = { face: EM, ranked: () => [[0, { record: { h: '右' }, piece: corner }]], glyph: () => whole,
  sequenceOf: () => '⿸𠂇口', parse: () => ['⿸', '𠂇', '口'] }

/** The box of a part whose top is at `top`, after the rule. */
function lowered(top, child = '口', origin = 'learned 右', region = EM) {
  const put = (piece, box, from) => placed(piece, piece.box, box, 0, from)
  const inner = put({ contours: [ring(0, 0, 1000, 1000)], box: EM }, mapped([400, 0, 900, top], EM, region), 'glyph')
  Composer.prototype.clearOfBar.call(composer, ['𠂇', child], [[put(corner, region, origin)], [inner]], region, region, true)
  return mapped(inner.target, region, EM)
}

test('lowers a part standing against the bar to the gap of the font', () => {
  for (const [top, child] of [[690, '口'], [640, '口'], [700, '石'], [740, '石']]) {
    const box = lowered(top, child)
    expect([box[0], box[1], box[2]]).toEqual([400, 0, 900])
    expect(Math.abs(box[3] - 500)).toBeLessThan(top > 700 ? 45 : 10)
  }
})

test('leaves a part clear of the bar, and one under a frame drawn from parts', () => {
  expect(lowered(590)[3]).toBe(590)
  expect(lowered(670, '石')[3]).toBe(670)
  expect(lowered(690, '口', 'glyph 𠂇')[3]).toBe(690)
})

test('scales the gap for a corner drawn in part of the em', () => {
  const half = [0, 0, 500, 500]
  expect(lowered(590, '口', 'learned 右', half)[3]).toBeCloseTo(590, 6)
  expect(Math.abs(lowered(690, '口', 'learned 右', half)[3] - 500)).toBeLessThan(10)
})

test('takes a falling stroke for no bar', () => {
  const fall = { ops: bar.ops, light: Float64Array.of(0, 0, 100, 0, 700, 1000, 600, 1000), heavy: Float64Array.of(0, 0, 100, 0, 700, 1000, 600, 1000) }
  const stroke = part(fall), inner = placed(part(ring(0, 0, 1000, 1000)), EM, [400, 0, 900, 690], 0, 'glyph')
  const font = { ...composer, ranked: () => [[0, { record: { h: '右' }, piece: stroke }]], glyph: () => part(fall, ring(400, 0, 900, 500)) }
  Composer.prototype.clearOfBar.call(font, ['𠂇', '口'], [[placed(stroke, EM, EM, 0, 'learned 右')], [inner]], EM, EM, true)
  expect(inner.target[3]).toBe(690)
})

test('moves the centre of a turned part with it', () => {
  const inner = placed(part(ring(0, 0, 1000, 1000)), EM, [400, 0, 900, 700], 0, 'glyph')
  inner.flips = [{ x: true, y: true, about: [650, 350] }]
  Composer.prototype.clearOfBar.call(composer, ['𠂇', '口'], [[placed(corner, EM, EM, 0, 'learned 右')], [inner]], EM, EM, true)
  expect(inner.flips[0].about[0]).toBeCloseTo(650, 6)
  expect(inner.flips[0].about[1]).toBeCloseTo(inner.target[3] / 2, 6)
  expect(inner.target[3]).toBeLessThan(510)
})

test('sets a level top as low as another level top, a tip as near as the nearest', () => {
  const tip = part(bar, sweep, ring(600, 0, 700, 680), ring(400, 0, 900, 300)), flat = part(bar, sweep, ring(400, 0, 900, 600))
  const glyphs = { 店: tip, 序: flat }
  const font = { ...composer, ranked: () => ['店', '序'].map(h => [0, { record: { h }, piece: corner }]),
    glyph: h => glyphs[h], parse: () => ['⿸', '𠂇', '占'] }
  const under = held => {
    const inner = placed(part(...held), EM, [400, 0, 900, 700], 0, 'glyph')
    Composer.prototype.clearOfBar.call(font, ['𠂇', '言'], [[placed(corner, EM, EM, 0, 'learned 店')], [inner]], EM, EM, true)
    return inner.target[3]
  }
  expect(Math.abs(under([ring(0, 0, 1000, 1000)]) - 600)).toBeLessThan(12)
  expect(under([ring(400, 0, 600, 1000), ring(0, 0, 1000, 500)])).toBeGreaterThan(660)
})

test('seats a box in the matching hand without resetting weight or squeezing 目', () => {
  function seat(hand, box) {
    const host = hand === '龵' ? '看' : '右'
    const font = { ...composer, exclude: new Set(), ranked: () => [[0, { record: { h: host }, piece: corner }]] }
    const outer = placed(corner, EM, EM, 0, 'learned 友')
    outer.weight = [0.5, 0.6]
    outer.hostPlacement = { source: EM, target: EM }
    const inner = placed(part(ring(...EM)), EM, [350, 0, 880, 690], 0, 'glyph')
    const parts = [outer, inner]
    Composer.prototype.fitBarBox.call(font, ['⿸', hand, box], parts)
    expect(parts[0].origin).toBe('learned ' + host)
    expect(parts[0].weight).toEqual([0.5, 0.6])
    expect(parts[0].hostPlacement).toBeUndefined()
    return inner.target[3]
  }
  expect(seat('龵', '目')).toBeCloseTo(500, -1)
  expect(seat('𠂇', '口')).toBeCloseTo(500, -1)
  for (const child of ['日', '田']) {
    const high = seat('𠂇', child)
    expect(high).toBeGreaterThan(550)
    expect(high).toBeLessThan(650)
  }
})
