import { expect, it } from 'bun:test'
import { commands, makePart, placed } from '../src/geometry.js'
import { Composer } from '../src/compose.js'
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
