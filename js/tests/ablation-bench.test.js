import { expect, it } from 'bun:test'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Composer } from '../src/compose.js'
import { commands, makePart, placed } from '../src/geometry.js'
import { compose, createSource } from '../src/loader.js'
import { RULE_CATEGORIES, RULES, RULES_BY_ID } from '../src/rule-registry.js'
import {
  ablationVerdict,
  alignedIoU,
  fixedIoU,
  frameWidthRatio,
  innerCavityOccupancy,
  minInterPartClearance,
  strokeWidthRatio,
  summarizeMetrics,
} from '../src/ablation-metrics.js'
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

it('enforces the rule-registry ratchet: every rule has valid metadata and every ruleOn() hook is registered', async () => {
  const seen = new Set()
  const input = { ...files, ...shards('g', Object.entries(records)) }
  const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  await src.ready()
  const composer = new Composer(src.store(), { fontStyle: 'sans' })

  for (const rule of RULES) {
    expect(seen.has(rule.id)).toBe(false)
    seen.add(rule.id)
    expect(rule.id).toMatch(/^[a-z0-9-]+$/)
    expect(RULE_CATEGORIES).toContain(rule.category)
    expect(rule.ops.length).toBeGreaterThan(0)
    expect(rule.witnesses.length).toBeGreaterThan(0)
    expect(rule.description.length).toBeGreaterThan(10)
    for (const witness of rule.witnesses) {
      expect(() => composer.parse(witness, true)).not.toThrow()
    }
  }

  // Every literal ruleOn('...') call in the composition rule modules must be registered.
  const srcDir = join(import.meta.dirname, '..', 'src')
  for (const file of ['compose.js', 'component-fixes.js', 'canopy-layout.js']) {
    const text = readFileSync(join(srcDir, file), 'utf8')
    for (const match of text.matchAll(/ruleOn\('([a-z0-9-]+)'/g)) {
      expect(RULES_BY_ID.has(match[1])).toBe(true)
    }
  }
})

it('traces fired rules and disables them when listed in disableRules', async () => {
  const input = {
    ...files,
    ...shards('g', Object.entries({
      ...records,
      器: character('器', [[100, 0, 900, 800]]),
      吅: character('吅', [[100, 0, 900, 800]]),
      犬: character('犬', [[100, 0, 900, 800]]),
      𫩏: character('𫩏', [[100, 0, 900, 800]]),
    })),
  }
  const src = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  await compose(src, '木', { fontStyle: 'sans' })

  const traced = new Composer(src.store(), { fontStyle: 'sans', traceRules: true })
  const qiTree = traced.parse('⿳吅犬𫩏', true)
  expect(traced.shapeProxy(qiTree)).toBe('器')
  expect(traced.ruleTrace.has('shape-proxy')).toBe(true)
  expect(traced.ruleTrace.has('wang-left')).toBe(false)

  const disabled = new Composer(src.store(), { fontStyle: 'sans', disableRules: ['shape-proxy'], traceRules: true })
  expect(disabled.shapeProxy(qiTree)).toBeNull()
  expect(disabled.ruleTrace.has('shape-proxy')).toBe(false)
})

it('computes fixedIoU vs alignedIoU, cavity occupancy, clearance, and stroke ratio accurately', () => {
  const truth = [rectPart(100, 0, 900, 800)]
  // Same shape (square) but shrunk to half size in the middle: alignedIoU stays ~1, fixedIoU drops to ~0.25.
  const shrunk = [rectPart(300, 200, 700, 600)]
  expect(alignedIoU(shrunk, truth, 64)).toBeGreaterThan(0.95)
  expect(fixedIoU(shrunk, truth, 64)).toBeLessThan(0.35)
  expect(frameWidthRatio(shrunk, truth)).toBeCloseTo(0.5, 2)

  const occ = innerCavityOccupancy([rectPart(300, 100, 700, 300)], [200, 0, 800, 400])
  expect(occ.widthRatio).toBeCloseTo(400 / 600, 2)
  expect(occ.heightRatio).toBeCloseTo(200 / 400, 2)

  const [rx, ry] = strokeWidthRatio(shrunk, truth, 96)
  expect(rx).toBeCloseTo(0.5, 1)
  expect(ry).toBeCloseTo(0.5, 1)

  const gap = minInterPartClearance([rectPart(100, 0, 400, 800), rectPart(480, 0, 800, 800)], 80)
  expect(gap).toBeCloseTo(1.0, 2)
})

it('enforces the deletion gate in ablationVerdict', () => {
  const baseline = summarizeMetrics([
    { ok: true, fixedIoU: 0.62, alignedIoU: 0.72, frameWidthRatio: 1.0, strokeRatio: [1, 1] },
    { ok: true, fixedIoU: 0.58, alignedIoU: 0.68, frameWidthRatio: 1.0, strokeRatio: [1, 1] },
  ])
  const recovered = summarizeMetrics([
    { ok: true, fixedIoU: 0.63, alignedIoU: 0.73, frameWidthRatio: 1.0, strokeRatio: [1, 1] },
    { ok: true, fixedIoU: 0.58, alignedIoU: 0.68, frameWidthRatio: 1.0, strokeRatio: [1, 1] },
  ])
  expect(ablationVerdict(baseline, recovered).pass).toBe(true)

  const regressed = summarizeMetrics([
    { ok: true, fixedIoU: 0.62, alignedIoU: 0.72, frameWidthRatio: 1.0, strokeRatio: [1, 1] },
    { ok: false },
  ])
  const v = ablationVerdict(baseline, regressed)
  expect(v.pass).toBe(false)
  expect(v.reasons.some(r => r.includes('coverage dropped'))).toBe(true)
})
