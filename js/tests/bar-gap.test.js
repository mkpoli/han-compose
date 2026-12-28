import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { placed } from '../src/geometry.js'

const ring = (x0, y0, x1, y1) => ({ ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]],
  light: Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1), heavy: Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1) })
const EM = [0, 0, 1000, 1000]
const part = (...contours) => ({ contours, box: EM })
const bar = ring(0, 700, 1000, 760), sweep = ring(0, 0, 200, 1000)
const corner = part(bar, sweep), whole = part(bar, sweep, ring(400, 0, 900, 500))
const composer = { ranked: () => [[0, { record: { h: '右' }, piece: corner }]], glyph: () => whole,
  sequenceOf: () => '⿸𠂇口', parse: () => ['⿸', '𠂇', '口'] }

/** The box of a part whose top is at `top`, after the rule. */
function lowered(top, child = '口', origin = 'learned 右') {
  const put = (piece, box, from) => placed(piece, piece.box, box, 0, from)
  const inner = put({ contours: [ring(0, 0, 1000, 1000)], box: EM }, [400, 0, 900, top], 'glyph')
  Composer.prototype.clearOfBar.call(composer, ['𠂇', child], [[put(corner, EM, origin)], [inner]], EM, EM, true)
  return inner.target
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
