import { expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

// 甲 stands for a character that writes a dot left of 木: the dot is its first contour, 150 by 240.
const dot = [100, 400, 250, 640]
const host = { h: '甲', d: 0, i: 0, j: 1, op: '⿰', ok: ['木'], r: 2, si: 780, v: 1,
  c: { b: dot, fr: [100, -80, 900, 820], g: 150, k: [0], wh: 1 } }
// 乙 stands for one that writes a longer, lower dot right of 木.
const low = [750, 100, 900, 500]
const lowHost = { ...host, h: '乙', i: 1, j: 0, c: { ...host.c, b: low, k: [2] } }
const source = () => {
  const assets = { ...files,
    ...shards('g', Object.entries({ ...records, 甲: { ...character('甲', [dot, [400, -60, 900, 0], [620, -80, 680, 820]]), s: '⿰丶木' },
      乙: { ...character('乙', [[100, -60, 600, 0], [320, -80, 380, 820], low]), s: '⿰木丶' } })),
    ...shards('p', [['L\t丶', [host]], ['R\t丶', [lowHost]]]) }
  return createSource(async name => assets[name] === undefined ? null : new Uint8Array(Buffer.from(assets[name])).buffer)
}

const drawn = async (/** @type {string} */ sequence) => (await compose(source(), sequence, { layout: 'composed', separate: true })).parts

it('keeps a dot as small and as high as its host sets it', async () => {
  const [left, wood] = await drawn('⿲丶木口')
  expect([left.origin, wood.origin]).toEqual(['host 甲', 'glyph 木'])
  // Filling its column the dot would stand the height of 木 beside it, over six times its width.
  expect(left.box[3]).toBeLessThan(wood.box[3] / 2)
  // Its middle is 520 in a face from -80 to 820: above the middle of the row.
  expect(left.box[1] + left.box[3] / 2).toBeLessThan(wood.box[1] + wood.box[3] / 2)
})

it('draws the two dots either side of a part from one cut', async () => {
  const [left, , right] = await drawn('⿲丶木丶')
  expect([left.origin, right.origin]).toEqual(['host 乙', 'host 乙'])
  for (const k of [1, 2, 3]) expect(left.box[k]).toBeCloseTo(right.box[k], 3)
  expect(left.box[0]).toBeLessThan(right.box[0])
})
