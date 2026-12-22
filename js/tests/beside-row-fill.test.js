import { expect, it, spyOn } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { Composer, keyOf } from '../src/compose.js'
import { character, files, identityOf, records, shards } from './fixtures/small-export.js'

const sourceOf = map => createSource(async name => {
  const file = map[name]
  return file === undefined ? null : new Blob([file]).arrayBuffer()
})

const extra = {
  𠃊: character('𠃊', [[100, 100, 200, 900], [100, 100, 900, 200]]),
  𠃎: character('𠃎', [[800, 100, 900, 900], [100, 100, 900, 200]]),
  丿: character('丿', [[450, 100, 550, 900]]),
  丨: character('丨', [[450, 100, 550, 900]]),
  丶: character('丶', [[400, 400, 600, 600]]),
}

const drawn = { ...records, ...extra }
const exportFiles = {
  ...files,
  'identity.json': identityOf(Object.entries(drawn)),
  ...shards('g', Object.entries(extra)),
}

it('allocates a compound aligned stroke row without learned shape feedback', async () => {
  const original = Composer.prototype.predict, calls = []
  const predict = spyOn(Composer.prototype, 'predict').mockImplementation(function (op, children) {
    calls.push(keyOf([op, ...children]))
    return original.call(this, op, children)
  })
  try {
    for (const [sequence, learned] of [
      ['⿰⿰𠃊丿⿰丨𠃎', false],
      ['⿰⿰𠃊丿⿰丨木', true],
      ['⿱⿰𠃊丿⿰丨𠃎', true],
      ['⿰𠃊丨', true],
    ]) {
      calls.length = 0
      await compose(sourceOf(exportFiles), sequence, { separate: true })
      expect(calls.includes(sequence)).toBe(learned)
    }
  } finally { predict.mockRestore() }
})

it('keeps corner strokes compact in beside columns while allowing vertical strokes to fill', async () => {
  const out = await compose(sourceOf(exportFiles), '⿰⿰𠃊丿⿰丨𠃎', { separate: true })
  expect(out.parts).toHaveLength(4)
  const [leftCorner, pie, stem, rightCorner] = out.parts
  const h = p => p.box[3]
  expect(h(pie)).toBeGreaterThan(h(leftCorner) * 1.4)
  expect(h(stem)).toBeGreaterThan(h(rightCorner) * 1.4)
  expect(leftCorner.box[1]).toBeLessThan(pie.box[1] + 25)
  expect(rightCorner.box[1]).toBeLessThan(stem.box[1] + 25)
  expect(h(leftCorner)).toBeGreaterThan(h(pie) * 0.4)
  expect(h(rightCorner)).toBeGreaterThan(h(stem) * 0.4)
  expect(leftCorner.box[0] + leftCorner.box[2]).toBeCloseTo(pie.box[0] + pie.box[2] / 2, 0)
  expect(rightCorner.box[0]).toBeCloseTo(stem.box[0] + stem.box[2] / 2, 0)
})

it('leaves an isolated corner pair unjoined', async () => {
  const { parts: [corner, stem] } = await compose(sourceOf(exportFiles), '⿰𠃊丨', { separate: true })
  expect(corner.box[0] + corner.box[2]).toBeLessThan(stem.box[0])
})

it('lets a falling stroke reach below its neighbour only where the silhouettes leave room', async () => {
  const diagonal = character('丿', [[100, 100, 800, 900]])
  const points = Int16Array.from([700, 900, 800, 900, 200, 100, 100, 100].map(v => v * 4))
  diagonal.G.p = [['MLLL', Buffer.from(points.buffer).toString('base64'), Buffer.alloc(16).toString('base64')]]
  const input = { ...files, ...shards('g', Object.entries({ ...drawn, 丿: diagonal })) }
  const { parts } = await compose(sourceOf(input), '⿲木⿰丶丿木', { separate: true })
  const dot = parts.find(p => p.origin === 'glyph 丶'), pie = parts.find(p => p.origin === 'glyph 丿')
  expect(pie.box[0]).toBeLessThan(dot.box[0] + dot.box[2] * 0.5)
  const blocked = await compose(sourceOf(exportFiles), '⿲木⿰丶丿木', { separate: true })
  const mark = blocked.parts.find(p => p.origin === 'glyph 丶'), straight = blocked.parts.find(p => p.origin === 'glyph 丿')
  expect(straight.box[0]).toBeGreaterThanOrEqual(mark.box[0] + mark.box[2])
})

it('keeps dots compact beside a vertical stroke in a narrow middle column', async () => {
  for (const seq of ['⿲丨⿰丶丿丨', '⿲丨〾丶丨']) {
    const out = await compose(sourceOf(exportFiles), seq, { separate: true })
    const dot = out.parts.find(p => p.origin === 'glyph 丶')
    const tall = out.parts.find(p => p.origin === 'glyph 丿' || p.origin === 'glyph 丨')
    expect(dot).toBeDefined()
    expect(tall).toBeDefined()
    expect(tall.box[3]).toBeGreaterThan(dot.box[3] * 1.4)
  }
})

it('marks variant-wrapped beside pairs the same as bare pairs', async () => {
  const bare = await compose(sourceOf(exportFiles), '⿰⿰口木⿰木口', { separate: true })
  const wrapped = await compose(sourceOf(exportFiles), '⿰〾⿰口木⿰木口', { separate: true })
  expect(wrapped.parts.map(p => Math.round(p.box[3]))).toEqual(bare.parts.map(p => Math.round(p.box[3])))
})

it('keeps a nested row dot at its cross-axis scale and prefers a native exact sibling donor', async () => {
  const dot = [100, 300, 140, 420]
  const high = [100, 600, 140, 720]
  const host = { h: '甲', d: 0, i: 0, j: 0, op: '⿰', ok: ['㇒'], r: 2, si: 1700, v: 1,
    c: { b: dot, fr: [100, -80, 650, 820], g: 100, k: [0], wh: 1 } }
  const other = { ...host, h: '乙', j: 1, op: '⿲', ok: ['木', '口'], c: { ...host.c, b: high } }
  const input = {
    ...files,
    ...shards('g', Object.entries({ ...drawn,
      甲: { ...character('甲', [dot, [600, -80, 650, 820]]), s: '⿰丶丿' },
      乙: { ...character('乙', [high, [600, -80, 650, 820]]), s: '⿲丶木口' },
    })),
    ...shards('p', [['L\t丶', [other, host]]]),
  }
  const out = await compose(sourceOf(input), '⿲木⿰丶丿木', { separate: true, layout: 'composed' })
  const mark = out.parts.find(p => p.origin === 'host 甲')
  expect(mark).toBeDefined()
  // Dividing the row into columns must not shrink the dot a second time with the row's width.
  expect(mark.box[3]).toBeGreaterThan(100)
  expect(mark.box[3]).toBeLessThan(150)
})

it('expands a squeezed written pair instead of collapsing to a wide atomic glyph', async () => {
  const withWideCrown = {
    ...drawn,
    丷: character('丷', [[100, 350, 400, 550], [600, 350, 900, 550]], { s: '⿰丶丿' }),
  }
  const crownFiles = {
    ...files,
    'identity.json': identityOf(Object.entries(withWideCrown)),
    ...shards('g', Object.entries({ ...extra, 丷: withWideCrown.丷 })),
  }
  const out = await compose(sourceOf(crownFiles), '⿲丨⿰丶丿丨')
  expect(out.parts.some(p => p.origin === 'glyph 丷')).toBe(false)
  expect(out.parts.some(p => p.origin === 'glyph 丿')).toBe(true)
})
