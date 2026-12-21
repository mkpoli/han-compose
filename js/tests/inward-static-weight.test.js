import { expect, it } from 'bun:test'
import { commands, makePart, placed } from '../src/geometry.js'
import { Composer } from '../src/compose.js'
import { inkOverlap, resolveInterlockCollision, taperTopUnderArch } from '../src/interlock-space.js'
import { createSource } from '../src/loader.js'
import { constants, files } from './fixtures/small-export.js'

const exportWith = (/** @type {object} */ manifest) => createSource(async name => {
  const all = { ...files, 'manifest.json': JSON.stringify({ ...JSON.parse(files['manifest.json']), heavy: 400,
    constants: { ...constants, stem: [[59.132, 99.132], [45.204, 85.204]] }, ...manifest }) }
  const file = all[/** @type {keyof typeof all} */ (name)]
  return file === undefined ? null : new Blob([file]).arrayBuffer()
})

/** A part whose measured stroke is `width`, its heavy master grown by `grow` (inward when negative). */
const part = (/** @type {number[]} */ box, /** @type {number[]} */ target, /** @type {number[]} */ width, grow = -20) => {
  const [x0, y0, x1, y1] = box
  const contour = { ops: commands('MLLL'), light: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]),
    heavy: Float64Array.from([x0 - grow, y0 - grow, x0 - grow, y1 + grow, x1 + grow, y1 + grow, x1 + grow, y0 - grow]), width }
  return placed(makePart([contour]), box, target, 0, 'test')
}

it('reads an export older than the weighted flag that draws at one weight as a static face', async () => {
  for (const [manifest, expected] of /** @type {[object, boolean][]} */ ([[{}, true], [{ weighted: false }, true], [{ weighted: true }, false], [{ heavy: 900 }, false]])) {
    const loaded = exportWith(manifest)
    await loaded.ready()
    expect(new Composer(loaded.store(), { fontStyle: 'pen-writing' }).staticFace).toBe(expected)
  }
})

it('brings every part of a face grown inward to the stroke the parts draw in their own glyphs', async () => {
  const loaded = exportWith({})
  await loaded.ready()
  const composer = new Composer(loaded.store(), { fontStyle: 'pen-writing' })
  const frame = part([0, 0, 500, 1000], [0, 0, 500, 1000], [50, 40])
  const thin = part([0, 0, 1000, 1000], [0, 0, 500, 500], [50, 40])
  const heavy = part([0, 0, 1000, 1000], [0, 0, 1000, 1000], [60, 48])
  composer.staticBalance([frame, thin, heavy])
  // Toward the inward master thins: the heavy part takes a positive weight, the thin one a negative one,
  // past what the half limit of a face grown outward would allow.
  expect(heavy.weight[0]).toBeGreaterThan(0)
  expect(thin.weight[0]).toBeLessThan(-0.375)
  expect(thin.weight[0]).toBeGreaterThanOrEqual(-1)
})

it('draws in the top of what an arch holds until it clears the sweeps', () => {
  // Two sweeps standing in from the sides at the height of the held part's top bar.
  const sweep = (/** @type {number[]} */ box) => part(box, box, [40, 40], 20)
  const arch = [sweep([0, 300, 250, 900]), sweep([750, 300, 1000, 900])]
  // A held part: a wide bar on top, a narrow body below it.
  const bar = { ops: commands('MLLL'), light: Float64Array.from([100, 300, 100, 360, 900, 360, 900, 300]),
    heavy: Float64Array.from([100, 300, 100, 360, 900, 360, 900, 300]), width: [40, 40] }
  const body = { ops: commands('MLLL'), light: Float64Array.from([400, -100, 400, 280, 600, 280, 600, -100]),
    heavy: Float64Array.from([400, -100, 400, 280, 600, 280, 600, -100]), width: [40, 40] }
  const held = placed(makePart([bar, body]), [100, -100, 900, 360], [100, -100, 900, 360], 0, 'test')
  expect(taperTopUnderArch(arch, [held])).toBe(true)
  const [top, low] = held.part.contours
  // The bar is drawn in about the middle; the body below the fade keeps its points.
  expect(top.light[0]).toBeGreaterThan(100)
  expect(top.light[4]).toBeLessThan(900)
  expect(500 - top.light[0]).toBeCloseTo(top.light[4] - 500, 6)
  expect(Array.from(low.light.slice(0, 2))).toEqual([400, -100])
  // A part already clear of the sweeps keeps its outline.
  const clear = placed(makePart([body]), [400, -100, 600, 280], [400, -100, 600, 280], 0, 'test')
  expect(taperTopUnderArch(arch, [clear])).toBe(false)
})

it('draws in the end of a bar that runs out above a stroke sweeping out lower down', () => {
  const sweep = (/** @type {number[]} */ box) => part(box, box, [40, 40], 20)
  const arch = [sweep([0, 300, 250, 900]), sweep([750, 300, 1000, 900])]
  const outline = (/** @type {number[]} */ points) => ({ ops: commands('MLLL'), light: Float64Array.from(points), heavy: Float64Array.from(points), width: [40, 40] })
  // A bar over a 丿 that sweeps out past the bar's left end at its foot, and a body to its right.
  const bar = outline([100, 300, 100, 360, 900, 360, 900, 300])
  const pie = outline([400, 280, 460, 280, 100, -100, 40, -100])
  const body = outline([400, -100, 400, 280, 600, 280, 600, -100])
  const held = placed(makePart([bar, pie, body]), [40, -100, 900, 360], [40, -100, 900, 360], 0, 'test')
  expect(taperTopUnderArch(arch, [held])).toBe(true)
  const [top, stroke] = held.part.contours
  expect(top.light[0]).toBeGreaterThan(100)
  expect(Array.from(stroke.light.slice(4))).toEqual([100, -100, 40, -100])
})

it('keeps what an arch holds within its own proportions, lowering it onto its foot where it cannot narrow', () => {
  const sweep = (/** @type {number[]} */ box) => part(box, box, [40, 40], 20)
  const arch = [sweep([250, 200, 330, 800]), sweep([670, 200, 750, 800])]
  const square = (/** @type {number[]} */ target) => part([0, 0, 1000, 1000], target, [40, 40], 0)
  const aspect = (/** @type {any} */ p) => (p.target[2] - p.target[0]) / (p.target[3] - p.target[1])
  // Already narrower for its height than its outline: it keeps its width and foot and is lowered,
  // no flatter than its outline allows.
  const narrow = square([300, -100, 700, 471])
  expect(resolveInterlockCollision(arch, [narrow], { centred: true })).toBe(true)
  expect(narrow.target[2] - narrow.target[0]).toBe(400)
  expect(narrow.target[1]).toBe(-100)
  expect(narrow.target[3]).toBeLessThan(471)
  expect(aspect(narrow)).toBeLessThanOrEqual(1 / 0.8 + 1e-9)
  // A part of its outline's shape narrows alone, down to the floor.
  const wide = square([300, -100, 700, 300])
  resolveInterlockCollision(arch, [wide], { centred: true })
  expect(wide.target[3]).toBe(300)
  expect(aspect(wide)).toBeLessThan(1)
})

it('draws an arch cut as one piece shorter over what it holds where its proportions keep it from narrowing', () => {
  const sweep = (/** @type {number[]} */ [x0, y0, x1, y1]) => ({ ops: commands('MLLL'), light: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]),
    heavy: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]), width: [40, 40] })
  const arch = placed(makePart([sweep([250, 200, 330, 800]), sweep([670, 200, 750, 800])]), [0, 0, 1000, 1000], [0, 0, 1000, 1000], 0, 'test')
  const held = part([0, 0, 1000, 1000], [300, -100, 700, 471], [40, 40], 0)
  expect(resolveInterlockCollision([arch], [held], { centred: true })).toBe(true)
  // The arch keeps its top and raises its feet; what it holds keeps its width and foot, and is lowered
  // less than the arch alone would leave it, clear of the sweeps.
  expect(arch.target[3]).toBe(1000)
  expect(arch.target[1]).toBeGreaterThan(0)
  expect(held.target[2] - held.target[0]).toBe(400)
  expect(held.target[1]).toBe(-100)
  expect(held.target[3]).toBeGreaterThan(471 - 0.4 * 571)
  expect(inkOverlap([arch], [held])).toBe(0)
})

it('lifts a part of a face grown inward no further than the stroke its own glyph draws', async () => {
  const loaded = exportWith({})
  await loaded.ready()
  const composer = new Composer(loaded.store(), { fontStyle: 'pen-writing' })
  const frame = part([0, 0, 1000, 1000], [0, 0, 1000, 1000], [60, 60])
  const small = part([0, 0, 1000, 1000], [0, 0, 800, 800], [40, 40])
  composer.staticBalance([frame, small])
  // Drawn at 32 against the parts' common stroke near 50, it is brought to its own 40 and no further.
  expect(composer.stroke[0]).toBeGreaterThan(45)
  expect(small.weight[0]).toBeCloseTo(-(40 / 32 - 1), 6)
})

it('slides the free end of a held bar in whole, keeping the outline of its cap', () => {
  const sweep = (/** @type {number[]} */ box) => part(box, box, [40, 40], 20)
  const arch = [sweep([0, 300, 250, 900]), sweep([750, 300, 1000, 900])]
  const outline = (/** @type {number[]} */ points) => ({ ops: commands('MLLLL'), light: Float64Array.from(points), heavy: Float64Array.from(points), width: [40, 40] })
  // A bar whose ends rise into a cap 80 long, over a narrow body.
  const bar = outline([100, 300, 180, 380, 820, 380, 900, 300, 500, 290])
  const body = outline([400, -100, 400, 280, 600, 280, 600, -100, 500, -100])
  const held = placed(makePart([bar, body]), [100, -100, 900, 380], [100, -100, 900, 380], 0, 'test')
  expect(taperTopUnderArch(arch, [held])).toBe(true)
  const [top] = held.part.contours
  expect(top.light[0]).toBeGreaterThan(100)
  expect(top.light[2] - top.light[0]).toBeCloseTo(80, 6)
  expect(top.light[6] - top.light[4]).toBeCloseTo(80, 6)
})
