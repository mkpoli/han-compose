// A character written with ⿺ that a face draws as a column (麥 in Woodblock) stands beside its part.
import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'

const square = (x0, y0, x1, y1) => ({ ops: 'MLLLZ', light: [x0, y0, x1, y0, x1, y1, x0, y1], heavy: [x0, y0, x1, y0, x1, y1, x0, y1] })
const glyph = (...boxes) => {
  const contours = boxes.map(b => square(...b)), at = k => boxes.map(b => b[k])
  return { contours, box: [Math.min(...at(0)), Math.min(...at(1)), Math.max(...at(2)), Math.max(...at(3))] }
}
// Each host: the column's upper and lower part, then the part beside it.
const hosts = {
  麩: glyph([0, 500, 450, 1000], [0, 0, 500, 480], [480, 100, 1000, 900]),
  麪: glyph([0, 500, 420, 1000], [0, 0, 460, 480], [500, 0, 1000, 950]),
}
const REGION = [0, 0, 1000, 1000]
const composer = ({ cuts = { 麩: [[0], [1]], 麪: [[0], [1]] }, host = null, excluded = [], forced = [] } = {}) => ({
  partial: false, C: {}, data: { kin: () => ({ cuts: { '⿺0\t麥': cuts }, KIN_NARROW: 0.8 }) },
  slot: (op, i) => `${op}${i}`, excluded: c => excluded.includes(c), forced: c => forced.includes(c), host: () => host, glyph: c => hosts[c], ink: () => 1,
})
const column = (options, node = ['⿺', '麥', '羽']) => Composer.prototype.columnHost.call(composer(options), node, REGION)

test('the column comes from the host whose other part reaches least over it', () => {
  const { parts, room } = column()
  expect(parts.map(p => p.origin)).toEqual(['kin 麪'])
  expect(parts[0].target).toEqual([0, 0, 460, 1000])
  // The held part takes that host's width and the height such parts have among the hosts.
  expect(room).toEqual([500, 0, 1000, 950])
  // A cut that names no outline of its host is passed over.
  expect(column({ cuts: { 麩: [[0], [1]], 麪: [[], []] } }).parts[0].origin).toBe('kin 麩')
  expect(column({ excluded: ['麪'] }).parts[0].origin).toBe('kin 麩')
})

test('a character some host draws round its part, or drawn as wide as the glyph, is no column', () => {
  expect(column({ host: {} })).toBeNull()
  expect(column({ cuts: { 麩: [[0], [2]] } })).toBeNull()
  expect(column({ forced: ['麥'] })).toBeNull()
  expect(column({}, ['⿺', '走', '羽'])).toBeNull()
  expect(column({}, ['⿰', '麥', '羽'])).toBeNull()
})
