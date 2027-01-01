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

test('a top with cuts and no usual box feeds the mean of its cuts to the layout', () => {
  expect(composer(cuts).predict('⿱', ['𡗗', '石'])[0][1]).toBeCloseTo(110, 3)
  // A cut from a nested host belongs to its parent's coordinates, not to the usual box of the place.
  const nested = [...cuts, { ...cut('𳇫', [0, 0, 10, 10]), d: 1, wh: 0 }]
  const record = composer(nested).withUsual('𡗗', 'T', {})
  expect(record.u.T[0].map(Math.round)).toEqual([44, 110, 982, 819])
})

test('a cut of a character left out of the drawing is left out of the mean', () => {
  expect(composer(cuts, {}, ['秦']).predict('⿱', ['𡗗', '石'])[0][1]).toBeCloseTo(103, 3)
})

test('a usual box the export gives is kept, and a top with no cuts takes the default of its place', () => {
  expect(composer(cuts, { u: { T: [[35, 208, 967, 840], [5, 67, 5, 1], 8] } }).predict('⿱', ['𡗗', '石'])[0][1]).toBeCloseTo(208, 3)
  expect(composer([]).predict('⿱', ['𡗗', '石'])[0][1]).toBeCloseTo(500, 3)
})

test('the part under such a top stands in the band its hosts leave below the cut', () => {
  // Without a foot (`fr`) and a gap (`g`) the hosts say nothing of what stands below the cut.
  const banded = cuts.map((h, i) => ({ ...h, fr: [h.b[0], [-93, -85, -87][i], h.b[2], h.b[3]], g: [-284, -223, -260][i] }))
  const c = composer(banded), [top, under] = c.predict('⿱', ['𡗗', '石'])
  expect(top.map(Math.round)).toEqual([44, 110, 982, 819])
  // The fake network sets the lower box to nothing, so the part stands on the hosts' mean foot, reaches
  // halfway from 0 to the band the hosts leave (382, 331 and 384 high), and is not widened.
  expect(under[0]).toBeCloseTo(0, 3)
  expect(under[2]).toBeCloseTo(0, 3)
  expect(under[1]).toBeCloseTo(-265 / 3, 3)
  expect(under[3]).toBeCloseTo(1097 / 6, 3)
  // Both boxes are read from cuts, so a whole-width host cut keeps them.
  expect(c.fromCuts.has(top) && c.fromCuts.has(under)).toBe(true)
})

test('a host band that ends below its foot leaves the lower box to the network', () => {
  const bad = cuts.map((h, i) => ({ ...h, fr: [h.b[0], 500, h.b[2], h.b[3]], g: [-284, -223, -260][i] }))
  const [top, under] = composer(bad).predict('⿱', ['𡗗', '石'])
  expect(top.map(Math.round)).toEqual([44, 110, 982, 819])
  const [, plainUnder] = composer(cuts).predict('⿱', ['𡗗', '石'])
  expect(under.map(Math.round)).toEqual(plainUnder.map(Math.round))
})

test('such a top gives way as far as the network moves it from the parts its hosts hold', () => {
  // The more outlines the lower part has, the higher this network sets the seam between the two.
  const bent = data.slice(), lowerCount = 1 + 81 + 9
  bent[lowerCount * 8 + 1] = 0.3
  bent[lowerCount * 8 + 7] = 0.3
  const seam = { ...layout, seeds: [[{ w: { rows, cols: 8, data: bent }, b: new Float32Array(8) }]] }
  const records = /** @type {Record<string, any>} */ ({ 勹: { ...character('勹', box), o: 1, f: zero },
    大: { ...character('大', box), o: 2, f: zero }, 背: { ...character('背', box), o: 5, f: zero },
    一: { ...character('一', box), o: 1, f: zero } })
  const held = [{ ...cut('𡗛', [90, 364, 855, 848]), ok: ['大'], fr: [49, -75, 962, 848], g: -70 }]
  const c = new Composer({ manifest: { constants, spelled: [] }, layout: seam, rec: (/** @type {string} */ key) => records[key] ?? null,
    hosts: (/** @type {string} */ written, /** @type {string} */ place) => written === '勹' && place === 'T' ? held : [], places: () => [] }, {})
  const over = c.predict('⿱', ['勹', '大']), dense = c.predict('⿱', ['勹', '背']), simple = c.predict('⿱', ['勹', '一'])
  expect(over[0].map(Math.round)).toEqual([90, 364, 855, 848])
  const raised = 300 * (Math.log1p(5) - Math.log1p(2)) / 3
  expect(dense[0][1]).toBeCloseTo(364 + raised, 3)
  // The head of the part below rises with the foot of the top.
  expect(dense[1][3] - over[1][3]).toBeCloseTo(raised, 3)
  // A moderate sparse-bottom downward shift is allowed when top growth and lower height stay bounded;
  // an extreme downward shift (e.g. a thin bar below) is rejected so the top never crushes the bottom.
  expect(simple[0][1]).toBeLessThan(364)
  expect(364 - simple[0][1]).toBeLessThanOrEqual((848 - 364) * 0.35)
  expect(simple[1][3] - simple[1][1]).toBeGreaterThanOrEqual(180)
  // Extreme downward shift (exceeding 35% top growth) is rejected and keeps cut box [364..848].
  const crushData = data.slice()
  crushData[lowerCount * 8 + 1] = 2.0
  crushData[lowerCount * 8 + 7] = 2.0
  const crushLayout = { ...layout, seeds: [[{ w: { rows, cols: 8, data: crushData }, b: new Float32Array(8) }]] }
  const cCrush = new Composer({ manifest: { constants, spelled: [] }, layout: crushLayout, rec: (/** @type {string} */ key) => records[key] ?? null,
    hosts: (/** @type {string} */ written, /** @type {string} */ place) => written === '勹' && place === 'T' ? held : [], places: () => [] }, {})
  expect(cCrush.predict('⿱', ['勹', '一'])[0][1]).toBe(364)
  // Extreme upward head overshoot (pushing lower head far above lifted top foot) is rejected.
  const overshootData = data.slice()
  overshootData[lowerCount * 8 + 1] = 0.3
  overshootData[lowerCount * 8 + 7] = 2.0
  const overshootLayout = { ...layout, seeds: [[{ w: { rows, cols: 8, data: overshootData }, b: new Float32Array(8) }]] }
  const cOver = new Composer({ manifest: { constants, spelled: [] }, layout: overshootLayout, rec: (/** @type {string} */ key) => records[key] ?? null,
    hosts: (/** @type {string} */ written, /** @type {string} */ place) => written === '勹' && place === 'T' ? held : [], places: () => [] }, {})
  expect(cOver.predict('⿱', ['勹', '背'])[0][1]).toBe(364)
  // A cut top that would be squeezed below its minimum retained height keeps its cut box.
  held[0].b[1] = 770
  const thin = c.predict('⿱', ['勹', '背'])
  expect(thin[0].map(Math.round)).toEqual([90, 770, 855, 848])
  // Opposing shifts (foot up, head down) do not widen the seam.
  held[0].b[1] = 364
  const opposedData = data.slice()
  opposedData[lowerCount * 8 + 1] = 0.3
  opposedData[lowerCount * 8 + 7] = -0.3
  const opposedLayout = { ...layout, seeds: [[{ w: { rows, cols: 8, data: opposedData }, b: new Float32Array(8) }]] }
  const cOpposed = new Composer({ manifest: { constants, spelled: [] }, layout: opposedLayout, rec: (/** @type {string} */ key) => records[key] ?? null,
    hosts: (/** @type {string} */ written, /** @type {string} */ place) => written === '勹' && place === 'T' ? held : [], places: () => [] }, {})
  expect(cOpposed.predict('⿱', ['勹', '背'])[0][1]).toBe(364)
})
