import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { drawnBox } from '../src/geometry.js'
import { compose, createSource } from '../src/loader.js'
import { character, files, shards } from './fixtures/small-export.js'

test('⿽ prefers upper-left opening above crossbar over larger under-bar pocket', async () => {
  // 弋/戈-like frame: crossbar at y=550..650, right stem at x=550..650, bottom-right foot.
  const outer = [[0, 550, 1000, 650], [550, 0, 650, 1000], [550, 0, 950, 120]]
  const inner = [[0, 0, 400, 400]]
  const records = { '\uE000': character('\uE000', outer), '\uE001': character('\uE001', inner) }
  const input = { ...files, ...shards('g', Object.entries(records)) }
  const source = createSource(async name => input[name] === undefined ? null : new Uint8Array(Buffer.from(input[name])).buffer)
  await source.ready()
  await source.load(source.filesOf(Object.keys(records)))
  await compose(source, '⿽\uE000\uE001', { face: [0, 0, 1000, 1000] })
  const c = new Composer(source.store(), { face: [0, 0, 1000, 1000], hosted: false })

  const parts = c.node(['⿽', '\uE000', '\uE001'], [0, 0, 1000, 1000])
  const [frame, inside] = parts
  const room = c.room('⿽', [frame], [0, 0, 1000, 1000])
  expect(room).not.toBeNull()
  expect(room[1]).toBeGreaterThanOrEqual(600)
  expect(room[2]).toBeLessThanOrEqual(600)
  const box = drawnBox(inside)
  expect(box[1]).toBeGreaterThanOrEqual(600)
  expect(box[2]).toBeLessThanOrEqual(600)
})
