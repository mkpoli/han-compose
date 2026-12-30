import { expect, it } from 'bun:test'
import { makePart } from '../src/geometry.js'
import { Composer, near } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }

const rect = (x0, y0, x1, y1) => {
  const light = Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1])
  return { ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light, heavy: light.slice(), width: null }
}
const placed = (...contours) => {
  const part = makePart(contours)
  return { part, source: part.box, target: part.box.slice(), weight: [0, 0], fixed: false }
}
/** 門 with its bars filled down to 500 and a hook at the foot of the right leg. */
const gate = () => placed(rect(100, 0, 160, 900), rect(840, 0, 900, 900), rect(100, 500, 450, 900), rect(550, 500, 900, 900), rect(740, 0, 840, 50))
const settle = (outer, inner) => Composer.prototype.settleSweeps.call({ C: constants, stroke: [60, 60], sweeps: [[[Object.assign(outer, { gateFrame: true })], [inner]]] })
const face = [0, 0, 1000, 1000]

it('brings a part that runs into the bars and the hook of 門 clear of both', () => {
  const outer = gate(), inner = placed(rect(220, 20, 780, 540)), before = inner.target.slice()
  expect(near([outer], [inner], face, 0, 200)).toBe(true)
  expect(settle(outer, inner)).toBe(true)
  expect(near([outer], [inner], face, 10, 200)).toBe(false)
  // It stays inside the box it stood in, and keeps its proportions.
  const [x0, y0, x1, y1] = inner.target
  expect(y1 - y0).toBeLessThan(before[3] - before[1])
  expect((x1 - x0) / (y1 - y0)).toBeCloseTo(560 / 520, 2)
})

it('leaves a part alone that stands clear of 門', () => {
  const outer = gate(), inner = placed(rect(300, 120, 700, 420)), before = inner.target.slice()
  expect(settle(outer, inner)).toBe(false)
  expect(inner.target).toEqual(before)
})

it('centres an offset part in both directions before reducing it', () => {
  const outer = gate(), inner = placed(rect(185, 10, 585, 310))
  expect(settle(outer, inner)).toBe(false) // no reweighting for a translation
  const [l, b, r, t] = inner.target
  expect(r - l).toBeCloseTo(400)
  expect(t - b).toBeCloseTo(300)
  expect(Math.abs((l + r) / 2 - 500)).toBeLessThan(10)
  expect(Math.abs((b + t) / 2 - 250)).toBeLessThan(10)
  expect(near([outer], [inner], face, 10, 200)).toBe(false)
})
