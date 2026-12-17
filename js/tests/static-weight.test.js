import { expect, it } from 'bun:test'
import { commands, makePart, placed } from '../src/geometry.js'
import { Composer } from '../src/compose.js'
import { centralStem, neckOf, seatStem } from '../src/interlock-space.js'
import { compose, createSource } from '../src/loader.js'
import { constants, files } from './fixtures/small-export.js'

const staticFiles = {
  ...files,
  'manifest.json': JSON.stringify({
    ...JSON.parse(files['manifest.json']),
    weighted: false,
    heavy: 400,
    constants: { ...constants, stem: [[59.132, 99.132], [45.204, 85.204]] },
  }),
}
const source = () => createSource(async name => {
  const file = staticFiles[name]
  return file === undefined ? null : new Blob([file]).arrayBuffer()
})

/** A part whose measured stroke is `width`, drawn from `box` into `target`. */
const part = (box, target, width, grow = 20) => {
  const [x0, y0, x1, y1] = box
  const contour = { ops: commands('MLLL'), light: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]),
    heavy: Float64Array.from([x0 - grow, y0 - grow, x0 - grow, y1 + grow, x1 + grow, y1 + grow, x1 + grow, y0 - grow]), width }
  return placed(makePart([contour]), box, target, 0, 'test')
}

it('lifts a thin part of a static face to the stroke the parts at their own size draw', async () => {
  const loaded = source()
  await loaded.ready()
  const composer = new Composer(loaded.store(), { fontStyle: 'fangsong' })
  expect(composer.staticFace).toBe(true)
  const frame = part([0, 0, 500, 1000], [0, 0, 250, 1000], [60, 45])
  const thin = part([0, 0, 1000, 1000], [0, 0, 400, 400], [60, 45])
  composer.staticBalance([frame, thin])
  expect(frame.weight).toEqual([0, 0])
  expect(thin.weight[0]).toBeGreaterThan(0)
  expect(thin.weight[1]).toBeGreaterThan(thin.weight[0])
  expect(thin.weight[1]).toBeLessThanOrEqual(0.75)
})

it('takes an inset heavy master the other way, as Kureedo\'s contours need', async () => {
  const loaded = source()
  await loaded.ready()
  const composer = new Composer(loaded.store(), { fontStyle: 'pen-writing' })
  const frame = part([0, 0, 500, 1000], [0, 0, 250, 1000], [60, 45])
  const thin = part([0, 0, 1000, 1000], [0, 0, 400, 400], [60, 45], -20)
  composer.staticBalance([frame, thin])
  expect(thin.weight[0]).toBeLessThan(0)
  expect(thin.weight[0]).toBeGreaterThanOrEqual(-0.375)
})

it('balances synthetic growth against the measured stem and its baked scale', async () => {
  const loaded = source()
  await loaded.ready()
  const composer = new Composer(loaded.store(), { fontStyle: 'fangsong' })
  const anchor = part([0, 0, 1000, 1000], [0, 0, 1000, 1000], [40, 40])
  const thin = part([0, 0, 1000, 1000], [0, 0, 500, 500], [60, 60])
  composer.staticBalance([anchor, thin])
  expect(thin.weight[0]).toBeCloseTo(0.5, 5)
  expect(thin.weight[1]).toBeCloseTo(0.5, 5)
  const baked = part([0, 0, 1000, 1000], [0, 0, 250, 250], [120, 120])
  baked.part.contours[0].scaled = [2, 2]
  composer.staticBalance([anchor, baked])
  expect(baked.weight).toEqual(thin.weight)
})

const lawFiles = stems => ({
  ...files,
  'manifest.json': JSON.stringify({
    ...JSON.parse(files['manifest.json']),
    weighted: true,
    heavy: 400,
    constants: { ...constants, stem: [[60, 100], [40, 80]], PART_STEMS: stems, STATIC: true, PART_SCALE_LEAST: 0.2, WEIGHT_GROWTH: 3 },
  }),
})

/** A square frame of `stroke`-wide strokes, drawn from the em's middle into `target`. */
const frame = (stroke, target) => {
  const ring = (a, b) => ({ ops: commands('MLLL'), light: Float64Array.from([a, a, a, b, b, b, b, a]),
    heavy: Float64Array.from([a, a, a, b, b, b, b, a]), width: [stroke, stroke] })
  const inner = ring(200 + stroke, 700 - stroke)
  inner.light = Float64Array.from([200 + stroke, 200 + stroke, 700 - stroke, 200 + stroke, 700 - stroke, 700 - stroke, 200 + stroke, 700 - stroke])
  inner.heavy = inner.light.slice()
  return placed(makePart([ring(200, 700), inner]), [200, 200, 700, 700], target, 0, 'test')
}

it('weights a part by the measured powers of its scale, against its own stem', async () => {
  const loaded = createSource(async name => {
    const file = lawFiles([0.25, 0.5])[name]
    return file === undefined ? null : new Blob([file]).arrayBuffer()
  })
  await loaded.ready()
  const composer = new Composer(loaded.store(), { fontStyle: 'fangsong' })
  expect(composer.staticFace).toBe(false)
  const whole = frame(50, [200, 200, 700, 700]), half = frame(50, [200, 200, 450, 450])
  composer.balance([whole, half])
  expect(whole.weight).toEqual([0, 0])
  // The frame's strokes are 50 wide and the heavy master 40 wider: grown by 40 / 50 at weight 1.
  expect(half.weight[0]).toBeCloseTo((0.5 ** -0.75 - 1) / (40 / 50), 6)
  expect(half.weight[1]).toBeCloseTo((0.5 ** -0.5 - 1) / (40 / 50), 6)
  // Below the smallest measured scale a part is weighted as one at that scale.
  const tiny = frame(50, [200, 200, 250, 250])
  composer.balance([whole, tiny])
  expect(tiny.weight[0]).toBeCloseTo((0.2 ** -0.75 - 1) / (40 / 50), 6)
  // A fallback's outline is grown in proportion to its stem: counted by the font's ratio.
  const borrowed = frame(50, [200, 200, 450, 450])
  for (const c of borrowed.part.contours) c.kindred = true
  composer.balance([whole, borrowed])
  expect(borrowed.weight[0]).toBeCloseTo((0.5 ** -0.75 - 1) / (100 / 60 - 1), 6)
})

it('holds parts of one character within the font\'s spread of a common stroke width', async () => {
  const input = lawFiles([0.25, 0.25])
  const manifest = JSON.parse(input['manifest.json'])
  manifest.constants.PART_SPREAD = [1.21, 1.21]
  const all = { ...input, 'manifest.json': JSON.stringify(manifest) }
  const loaded = createSource(async name => all[name] === undefined ? null : new Blob([all[name]]).arrayBuffer())
  await loaded.ready()
  const composer = new Composer(loaded.store(), { fontStyle: 'fangsong' })
  const thick = frame(60, [200, 200, 700, 700]), thin = frame(30, [200, 200, 700, 700])
  composer.balance([thick, thin])
  const widths = [60 * (1 + thick.weight[0] * 40 / 60), 30 * (1 + thin.weight[0] * 40 / 30)]
  expect(widths[0] / widths[1]).toBeCloseTo(1.21, 6)
  expect(widths[1]).toBeGreaterThan(30)
  expect(widths[0]).toBeLessThan(60)
})

it('keeps the least gap between neighbouring parts once they are weighted', async () => {
  const loaded = source()
  await loaded.ready()
  const edges = weight => {
    const composer = new Composer(loaded.store(), { fontStyle: 'fangsong' })
    composer.C.FACING_LEAST = [24, 24]
    const left = part([100, 0, 400, 800], [100, 0, 400, 800], [60, 45])
    const right = part([420, 0, 700, 800], [420, 0, 700, 800], [60, 45])
    left.weight = right.weight = [weight, 0]
    composer.spaced.push([0, [left], [right]])
    composer.clear([left, right])
    return [left.target[2], right.target[0]]
  }
  // Twenty units apart as laid out; at half weight each grows ten into the gap and they touch.
  const [end, start] = edges(0.5)
  expect(end).toBeLessThan(400)
  expect(start).toBeGreaterThan(420)
  expect(start - end - 20).toBeGreaterThanOrEqual(20)
  // Unweighted parts stay where the layout spaced them.
  expect(edges(0)).toEqual([400, 420])
})

it('keeps the least gap at the closest strokes where the median gap looks clear', async () => {
  const loaded = source()
  await loaded.ready()
  const rect = (x0, y0, x1, y1) => ({ ops: commands('MLLL'), light: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]),
    heavy: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]), width: [60, 45] })
  const spaced = least => {
    const composer = new Composer(loaded.store(), { fontStyle: 'fangsong' })
    composer.C.FACING_LEAST = least
    // A block with one spur reaching across most of the gap, as the foot of 艹 reaches the head of 南.
    const left = placed(makePart([rect(100, 0, 400, 800), rect(400, 380, 520, 420)]), [100, 0, 520, 800], [100, 0, 520, 800], 0, 'test')
    const right = part([560, 0, 860, 800], [560, 0, 860, 800], [60, 45])
    composer.space(0, [[left], [right]])
    return right.target[0] - left.target[2]
  }
  // The median gap clears the facing gap, so only the least gap at the spur moves the parts apart.
  expect(spaced(undefined)).toBe(40)
  expect(spaced([60, 60])).toBeGreaterThanOrEqual(56)
})

it('falls back to each style calibrated least gap when an export omits or partially specifies FACING_LEAST', async () => {
  const loaded = source()
  await loaded.ready()
  const rect = (x0, y0, x1, y1) => ({ ops: commands('MLLL'), light: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]),
    heavy: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]), width: [60, 45] })
  const gapFor = (fontStyle, facingLeast = undefined) => {
    const composer = new Composer(loaded.store(), { fontStyle })
    composer.C.FACING_LEAST = facingLeast
    const left = placed(makePart([rect(100, 0, 400, 800), rect(400, 380, 564, 420)]), [100, 0, 564, 800], [100, 0, 564, 800], 0, 'test')
    const right = part([560, 0, 860, 800], [560, 0, 860, 800], [60, 45])
    composer.space(0, [[left], [right]])
    return right.target[0] - left.target[2]
  }
  // Sans keeps an 8u minimum clearance while pen-writing keeps 25u, without blowing open to FACING (72u).
  expect(gapFor('sans')).toBeLessThan(20)
  expect(gapFor('pen-writing')).toBeGreaterThan(gapFor('sans'))
  expect(gapFor('pen-writing')).toBeLessThan(35)
  // Partial FACING_LEAST arrays resolve missing axes from the style fallback instead of NaN.
  const partialGap = gapFor('pen-writing', [])
  expect(Number.isFinite(partialGap)).toBe(true)
  expect(partialGap).toBeGreaterThanOrEqual(20)
  // clear() also applies pen-writing's 25u horizontal floor rather than flat 12u.
  const pen = new Composer(loaded.store(), { fontStyle: 'pen-writing' })
  pen.C.FACING_LEAST = undefined
  const wLeft = part([100, 0, 400, 800], [100, 0, 400, 800], [60, 45])
  const wRight = part([416, 0, 716, 800], [416, 0, 716, 800], [60, 45])
  wLeft.weight = wRight.weight = [0.2, 0]
  pen.spaced.push([0, [wLeft], [wRight]])
  pen.clear([wLeft, wRight])
  expect(wRight.target[0] - wLeft.target[2]).toBeGreaterThan(20)
})

it('fits what an arch holds again after a static face has weighted it', async () => {
  const loaded = source()
  await compose(loaded, '⿱厃口', { fontStyle: 'fangsong' })
  const composer = new Composer(loaded.store(), { fontStyle: 'fangsong' }), order = []
  for (const step of ['staticBalance', 'clearInterlocks', 'settleJoints']) {
    const run = composer[step].bind(composer)
    composer[step] = (...args) => (order.push(step), run(...args))
  }
  composer.compose('⿱厃口')
  expect(order.slice(-3)).toEqual(['staticBalance', 'clearInterlocks', 'settleJoints'])
})

it('leaves a gap between an arch and what it holds in a static face', async () => {
  const loaded = source()
  await compose(loaded, '⿱厃口', { fontStyle: 'fangsong' })
  const gap = (/** @type {boolean} */ staticFace, top = 497) => {
    const composer = new Composer(loaded.store(), { fontStyle: 'fangsong' })
    composer.staticFace = staticFace
    const leg = part([0, 0, 300, 300], [600, 500, 900, 800], 80)
    const held = part([0, 0, 800, top - 100], [100, 100, 900, top], 80)
    composer.interlocked = [[[leg], [held], 0, staticFace]]
    composer.clearInterlocks([leg, held])
    return leg.target[1] - held.target[3]
  }
  expect(gap(true)).toBeGreaterThanOrEqual(12)
  expect(gap(true, 525)).toBeGreaterThanOrEqual(12)
  expect(gap(false)).toBe(3)
})

it('keeps what an arch holds centred when one side of it is crowded in a static face', async () => {
  const loaded = source()
  await compose(loaded, '⿱厃口', { fontStyle: 'fangsong' })
  const composer = new Composer(loaded.store(), { fontStyle: 'fangsong' })
  const leg = part([0, 0, 300, 800], [870, 0, 1170, 800], 80)
  const held = part([0, 0, 800, 500], [100, 100, 900, 600], 80)
  composer.interlocked = [[[leg], [held], 0, true]]
  composer.clearInterlocks([leg, held])
  expect(held.target[2]).toBeLessThan(870)
  expect((held.target[0] + held.target[2]) / 2).toBeCloseTo(500, 6)
})

it('seats the stem of what an arch holds, whatever its outline does beside it', () => {
  const arch = part([0, 0, 900, 300], [50, 500, 950, 800], 80)
  // A stem at 400 under a bar that reaches further to the left: the outline's middle is 380.
  const held = () => [part([0, 0, 40, 400], [380, 0, 420, 400], 40), part([0, 0, 600, 40], [80, 200, 680, 240], 40)]
  const group = held()
  expect(Math.abs((centralStem(group) ?? 0) - 400)).toBeLessThan(5)
  expect(seatStem([arch], group, -0.03)).toBe(true)
  expect(Math.abs((centralStem(group) ?? 0) - 473)).toBeLessThan(5)
  expect(group[1].target[0] - group[0].target[0]).toBeCloseTo(-300, 6)
})

it('leaves a part without a central stem where the layout put it', () => {
  const arch = part([0, 0, 900, 300], [50, 500, 950, 800], 80)
  const box = [part([0, 0, 40, 400], [300, 0, 340, 400], 40), part([0, 0, 40, 400], [660, 0, 700, 400], 40)]
  const short = [part([0, 0, 40, 200], [480, 200, 520, 400], 40), part([0, 0, 400, 40], [300, 0, 700, 40], 40)]
  for (const group of [box, short]) {
    const before = group.map(p => p.target.slice())
    expect(seatStem([arch], group, -0.03)).toBe(false)
    expect(group.map(p => p.target)).toEqual(before)
  }
})

it('finds the neck of 天 above the legs that spread below it', () => {
  // Two bars, the neck between them at 480, and two legs that stand apart under the second bar.
  const held = [part([0, 0, 400, 40], [300, 400, 700, 440], 40), part([0, 0, 600, 40], [200, 240, 800, 280], 40),
    part([0, 0, 40, 120], [460, 280, 500, 400], 40),
    part([0, 0, 40, 240], [250, 0, 290, 240], 40), part([0, 0, 40, 240], [710, 0, 750, 240], 40)]
  expect(centralStem(held)).toBeNull()
  expect(Math.abs((neckOf(held) ?? 0) - 480)).toBeLessThan(4)
  const arch = part([0, 0, 900, 300], [50, 500, 950, 800], 80)
  expect(seatStem([arch], held, -0.01, neckOf)).toBe(true)
  expect(Math.abs((neckOf(held) ?? 0) - 491)).toBeLessThan(4)
})
