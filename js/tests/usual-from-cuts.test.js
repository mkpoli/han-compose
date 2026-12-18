import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { character, constants } from './fixtures/small-export.js'

const box = [[100, 0, 900, 800]], zero = Array.from({ length: 71 }, () => 0)
const rows = 1 + 2 * 81, data = new Float32Array(rows * 8)
// One linear seed: the second output reads the mean y0 of the first operand's usual box.
data[(1 + 1) * 8 + 1] = 1
const layout = { ops: ['⿱'], shape: 71, defaults: { T: [0, 500, 1000, 800], B: [0, 0, 1000, 500] },
  seeds: [[{ w: { rows, cols: 8, data }, b: new Float32Array(8) }]] }
const cut = (/** @type {string} */ h, /** @type {number[]} */ b) => ({ h, k: [0], b, op: '⿱', i: 0, ok: ['禾'], si: 400, d: 0, j: 1, v: 1, wh: 1 })
const cuts = [cut('奉', [42, 98, 981, 820]), cut('奏', [52, 108, 992, 815]), cut('秦', [37, 124, 973, 821])]
const composer = (/** @type {any[]} */ held, /** @type {any} */ arch = {}, /** @type {string[]} */ exclude = []) => {
  const records = /** @type {Record<string, any>} */ ({ 𡗗: { ...character('𡗗', box), o: 5, f: zero, ...arch }, 石: { ...character('石', box), o: 2, f: zero } })
  return new Composer({ manifest: { constants, spelled: [] }, layout, rec: (/** @type {string} */ key) => records[key] ?? null,
    hosts: (/** @type {string} */ written, /** @type {string} */ place) => written === '𡗗' && place === 'T' ? held : [], places: () => [] }, { exclude })
}

test('a top with cuts and no usual box is laid out from the mean of its cuts', () => {
  expect(composer(cuts).predict('⿱', ['𡗗', '石'])[0][1]).toBeCloseTo(110, 3)
})

test('a cut of a character left out of the drawing is left out of the mean', () => {
  expect(composer(cuts, {}, ['秦']).predict('⿱', ['𡗗', '石'])[0][1]).toBeCloseTo(103, 3)
})

test('a usual box the export gives is kept, and a top with no cuts takes the default of its place', () => {
  expect(composer(cuts, { u: { T: [[35, 208, 967, 840], [5, 67, 5, 1], 8] } }).predict('⿱', ['𡗗', '石'])[0][1]).toBeCloseTo(208, 3)
  expect(composer([]).predict('⿱', ['𡗗', '石'])[0][1]).toBeCloseTo(500, 3)
})
