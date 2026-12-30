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

it('keeps a projecting pair proportional inside its original extent', () => {
  const outer = gate(), inner = placed(rect(300, -100, 700, 200))
  settle(outer, inner)
  const [l, b, r, t] = inner.target
  expect((r - l) / (t - b)).toBeCloseTo(4 / 3)
  expect(outer.target).toEqual([100, -50, 900, 850])
  expect(near([outer], [inner], face, 0, 200)).toBe(false)
})

it('clears the bars with the full heavy outline above and left of the target', () => {
  for (const [outline, heavy] of [
    [rect(270, 35, 650, 465), rect(245, 10, 675, 490)],
    [rect(270, 60, 650, 440), rect(220, 60, 650, 490)],
  ]) {
    const outer = gate(), inner = placed(outline)
    outline.heavy = heavy.light
    inner.weight = [1, 1]
    settle(outer, inner)
    expect(near([outer], [inner], face, 0, 200)).toBe(false)
  }
})

it('leaves a gate whose rotation is baked into the contours in its own opening', async () => {
  const { turnParts } = await import('../src/turned-parts.js')
  const outer = gate(), inner = placed(rect(460, 120, 540, 420))
  turnParts([outer, inner], face, 30)
  const before = inner.target.slice()
  settle(outer, inner)
  expect(inner.target).toEqual(before)
})

it('still centres a pair with a shared deferred half-turn', () => {
  const outer = gate(), inner = placed(rect(185, 10, 585, 310))
  const reference = placed(rect(185, 10, 585, 310))
  settle(gate(), reference)
  outer.flips = inner.flips = [{ x: true, y: true, about: [500, 500] }]
  settle(outer, inner)
  expect(inner.target).toEqual(reference.target)
})
