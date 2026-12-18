import { expect, it } from 'bun:test'
import { commands, makePart, placed } from '../src/geometry.js'
import { Composer } from '../src/compose.js'
import { taperTopUnderArch } from '../src/interlock-space.js'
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
