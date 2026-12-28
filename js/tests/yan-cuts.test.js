import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'

const ring = (x0, y0, x1, y1) => ({ ops: [['M', 1, false], ['L', 1, false], ['L', 1, false], ['L', 1, false]],
  light: Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1), heavy: Float64Array.of(x0, y0, x1, y0, x1, y1, x0, y1) })
const speech = first => ({ contours: [first, ring(0, 700, 1000, 760), ring(200, 0, 800, 300)], box: [0, 0, 1000, 1000] })
const level = speech(ring(150, 930, 850, 1000)), slanting = speech(ring(450, 850, 600, 1000))

test('言 is looked for under 訁 first, then under its own name', () => {
  const composer = { renderKey: node => node === '言' ? '訁' : node, formsIn: () => [], identity: key => key === '訁' ? { s: '言' } : { s: '⿱日一' } }
  const names = node => Composer.prototype.alternatives.call(composer, node, 'B')
  expect(names('言')).toEqual(['訁', '言'])
  expect(names('旦')).toEqual(['旦'])
})

test('a cut of 言 keeps the first stroke of the font', () => {
  const composer = glyph => ({ partial: false, own: () => true, excluded: () => true, glyph: () => glyph,
    C: { COMBINING_PLACES: [], ENCLOSING_PLACES: [] } })
  const rows = [level, slanting].map((piece, i) => [i, { piece, record: { h: i ? '㢇' : '信', v: 1 } }])
  const kept = (glyph, written) => Composer.prototype.nativeShapes.call(composer(glyph), rows, written, 'B').map(r => r[1].record.h)
  expect(kept(level, '言')).toEqual(['信'])
  expect(kept(slanting, '言')).toEqual(['㢇'])
  expect(kept(level, '音')).toEqual(['信', '㢇'])
})
