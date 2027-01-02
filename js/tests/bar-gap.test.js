import { fitHand } from '../src/hand-frames.js'
import faces from './fixtures/hand-frames.json' with { type: 'json' }
import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { fill, groupRings, mapped, partOf, placed, pointsBox, union } from '../src/geometry.js'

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

// Primary glyph records from the six web exports, shared with test_bar_gap.py.
function fit(fontStyle, records, hand, child) {
  const font = { fontStyle, exclude: new Set(), glyphRecord: ch => records[ch] }
  const outer = placed(corner, EM, EM, 0, 'learned 友', [0.5, 0.6])
  const inner = placed(part(ring(...EM)), EM, [350, 0, 880, 690], 0, 'glyph')
  Object.assign(inner, { leaf: 1, owner: 1 })
  const parts = [outer, inner]
  fitHand(font, ['⿸', hand, child], parts)
  return parts
}

for (const [style, records] of Object.entries(faces)) {
  test(style + ' keeps the native hand clear of the box at the original ink size', () => {
    const bounds = parts => union(groupRings(parts, 32).map(pointsBox))
    for (const [hand, host, native] of [['𠂇', '右', '口'], ['龵', '看', '目']]) {
      for (const child of '口日田目') {
        const parts = fit(style, records, hand, child)
        expect(parts[0].origin).toBe('cut ' + host)
        expect(parts[1]).toMatchObject({ leaf: 1, owner: 1 })
        bounds(parts).forEach((v, i) => expect(v).toBeCloseTo(EM[i], 5))
        const [frame, box] = parts.map(p => fill(groupRings([p]), 128, EM))
        for (let x = 64; x < 96; x++) {
          const column = Array.from({ length: 128 }, (_, y) => y * 128 + x)
          const top = column.findIndex(i => box[i])
          if (top < 0) continue
          expect(top - column.findLastIndex(i => frame[i])).toBeGreaterThan(3)
        }
        if (child !== native) continue
        const glyph = partOf(records[host])
        const original = placed(glyph, glyph.box, glyph.box, 0, '')
        const reference = fill(groupRings([original], 32), 128, bounds([original]))
        const mismatch = reference.reduce((n, ink, i) => n + (ink !== (frame[i] || box[i]) ? 1 : 0), 0)
        expect(mismatch).toBeLessThan(100)
      }
    }
  })
}

test('rejects substituted or changed native cuts', () => {
  const records = faces.regular
  for (const source of [{ ...records.右, v: 0 }, records.看]) {
    expect(fit('regular', { ...records, 右: source }, '𠂇', '口')[0].origin).toBe('learned 友')
  }
})
