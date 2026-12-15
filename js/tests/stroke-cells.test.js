import { expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

// 甲 stands for a character that writes a dot left of 木: the dot is its first contour, 150 by 240.
const dot = [100, 400, 250, 640]
const host = { h: '甲', d: 0, i: 0, j: 1, op: '⿰', ok: ['木'], r: 2, si: 780, v: 1,
  c: { b: dot, fr: [100, -80, 900, 820], g: 150, k: [0], wh: 1 } }
const source = () => {
  const assets = { ...files,
    ...shards('g', Object.entries({ ...records, 甲: { ...character('甲', [dot, [400, -60, 900, 0], [620, -80, 680, 820]]), s: '⿰丶木' } })),
    ...shards('p', [['L\t丶', [host]]]) }
  return createSource(async name => assets[name] === undefined ? null : new Uint8Array(Buffer.from(assets[name])).buffer)
}

it('keeps a dot in a row of three to its own proportions', async () => {
  const parts = (await compose(source(), '⿲丶木口', { layout: 'composed', separate: true })).parts
  const drawn = parts.find(part => part.origin === 'host 甲')
  expect(drawn).toBeDefined()
  // Filling its column the dot would stand the height of 木 beside it, over six times its width.
  const wood = parts.find(part => part.origin === 'glyph 木')
  expect(drawn.box[3]).toBeLessThan(wood.box[3] / 2)
})
