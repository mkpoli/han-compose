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
  const out = await compose(sourceOf(exportFiles), '⿲丨⿰丶丿丨', { separate: true })
  const dot = out.parts.find(p => p.origin === 'glyph 丶')
  const pie = out.parts.find(p => p.origin === 'glyph 丿')
  expect(dot).toBeDefined()
  expect(pie).toBeDefined()
  expect(pie.box[3]).toBeGreaterThan(dot.box[3] * 1.4)
})
