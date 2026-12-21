import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { commands, makePart, placed } from '../src/geometry.js'
import { forwardWithSpread } from '../src/layout.js'
import { compose, createSource } from '../src/loader.js'
import { SHAPE_LEN, blendByUncertainty, shapeFeaturesFromParts } from '../src/subtree-features.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const rectPart = (x0, y0, x1, y1, origin = 'test') => {
  const contour = {
    ops: commands('MLLL'),
    light: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]),
    heavy: Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0]),
    width: [60, 45],
  }
  const box = [x0, y0, x1, y1]
  return placed(makePart([contour], box), box, box, 0, origin)
}

it('computes 71-dim shape features matching compose_layout.py from placed parts', () => {
  const parts = [rectPart(100, 0, 900, 400)] // 800 x 400 (aspect 2:1)
  const res = shapeFeaturesFromParts(parts, 1200)
  expect(res).not.toBeNull()
  expect(res.o).toBe(1)
  expect(res.f.length).toBe(SHAPE_LEN)
  expect(res.f[0]).toBe(1)
  expect(res.f[1]).toBeCloseTo(0.1, 3)
  expect(res.f[2]).toBeCloseTo(0.0, 3)
  expect(res.f[3]).toBeCloseTo(0.9, 3)
  expect(res.f[4]).toBeCloseTo(0.4, 3)
  expect(res.f[5]).toBeCloseTo(Math.log(1200) / 10, 4)
  expect(res.f[6]).toBeCloseTo(Math.log(2), 4)
  // Full solid rectangle fills its own bounding box: every 8x8 grid cell is ~1.
  const grid = res.f.slice(7)
  expect(grid.length).toBe(64)
  expect(grid.reduce((s, v) => s + v, 0) / 64).toBeGreaterThan(0.9)
})

it('blends predicted boxes toward fallback only when seed spread exceeds threshold', () => {
  const pred = [[0, 0, 200, 800], [200, 0, 1000, 800]]
  const fall = [[0, 0, 500, 800], [500, 0, 1000, 800]]
  expect(blendByUncertainty(pred, fall, 30, 55, 130)).toEqual(pred)
  const mid = blendByUncertainty(pred, fall, 92.5, 55, 130)
  expect(mid[0][2]).toBeCloseTo(350, 1)
  expect(blendByUncertainty(pred, fall, 150, 55, 130)).toEqual(fall)
})

it('reports zero spread for identical seeds and positive spread for disagreeing seeds', () => {
  const makeSeed = val => [{ w: { rows: 1, cols: 8, data: new Float32Array(8) }, b: Float32Array.from(Array(8).fill(val)) }]
  const agree = forwardWithSpread({ seeds: [makeSeed(0.5), makeSeed(0.5)] }, [1])
  expect(agree.spread).toBe(0)
  const disagree = forwardWithSpread({ seeds: [makeSeed(0.4), makeSeed(0.6)] }, [1])
  expect(disagree.spread).toBeCloseTo(100, 1)
})

it('synthesizes bottom-up subtree shape features in predict() for unseen compound operands without side effects', async () => {
  const input = {
    ...files,
    ...shards('g', Object.entries({
      ...records,
      木: character('木', [[100, 0, 900, 800]]),
      口: character('口', [[150, 100, 850, 700]]),
    })),
  }
  const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  await compose(src, '⿰木⿱口木', { fontStyle: 'sans' })

  const c = new Composer(src.store(), { fontStyle: 'sans', traceRules: true })
  const tree = c.parse('⿰木⿱口木', true)
  const rec = c.subtreeRecord(tree[2], null)
  expect(rec).not.toBeNull()
  expect(rec.o).toBeGreaterThanOrEqual(2)
  expect(rec.f.length).toBe(c.layout.shape)
  // Probing must not pollute layout side-effect arrays or ruleTrace.
  expect(c.columns.length).toBe(0)
  expect(c.spaced.length).toBe(0)
  expect(c.ruleTrace.size).toBe(0)
  // Second call hits the cache.
  expect(c.subtreeFeatures.has('⿱口木')).toBe(true)
})
