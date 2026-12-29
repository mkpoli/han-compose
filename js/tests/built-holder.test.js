import { expect, it } from 'bun:test'
import { compose, createSource } from '../src/loader.js'
import { pathRings, pointsBox, union } from '../src/geometry.js'
import { character, files, shards } from './fixtures/small-export.js'

/** 尸 round a barred 十, which fills it and leaves the lower right hardly any room, and a part to hold. */
const data = {
  ...files,
  ...shards('g', Object.entries({
    '尸': character('尸', [[100, 0, 160, 840], [100, 780, 900, 840]]),
    '十': character('十', [[250, -80, 900, -20], [250, 170, 900, 230], [250, 420, 900, 480], [250, 680, 900, 740], [545, -80, 605, 740]]),
    '口': character('口', [[150, 0, 850, 60], [150, 740, 850, 800], [150, 0, 210, 800], [790, 0, 850, 800]]),
  })),
}
const source = () => createSource(async name => data[name] === undefined ? null : Uint8Array.from(Buffer.from(data[name])).buffer)
const box = parts => union(parts.flatMap(p => pathRings(p.d, 8)).map(pointsBox))

it('sets a part beside a holder built from several parts that leaves it only a scrap', async () => {
  const options = { fontStyle: 'fangsong' }
  const held = await compose(source(), '⿺⿸尸十口', options)
  const beside = await compose(source(), '⿰⿸尸十口', options)
  expect(held.parts.map(p => p.d)).toEqual(beside.parts.map(p => p.d))
  const [, top, , bottom] = box(held.parts.slice(-1))
  expect(bottom - top).toBeGreaterThan(500)
})
