import { expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { character, files, identityOf, records, shards } from './fixtures/small-export.js'

const sourceOf = map => createSource(async name => {
  const file = map[name]
  return file === undefined ? null : new Blob([file]).arrayBuffer()
})

const extra = {
  𠃊: character('𠃊', [[100, 100, 200, 900], [100, 800, 900, 900]]),
  𠃎: character('𠃎', [[800, 100, 900, 900], [100, 800, 900, 900]]),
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

it('keeps corner strokes compact in beside columns while allowing vertical strokes to fill', async () => {
  const out = await compose(sourceOf(exportFiles), '⿰⿰𠃊丿⿰丨𠃎', { separate: true })
  expect(out.parts).toHaveLength(4)
  const [leftCorner, pie, stem, rightCorner] = out.parts
  const h = p => p.box[3]
  expect(h(pie)).toBeGreaterThan(h(leftCorner) * 1.4)
  expect(h(stem)).toBeGreaterThan(h(rightCorner) * 1.4)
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
