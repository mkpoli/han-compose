import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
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
    '一': character('一', [[150, 380, 850, 440]]),
  })),
}
const source = () => createSource(async name => data[name] === undefined ? null : Uint8Array.from(Buffer.from(data[name])).buffer)
const box = parts => union(parts.flatMap(p => pathRings(p.d, 8)).map(pointsBox))

it('sets a part beside a roofed holder built from several parts that leaves it only a scrap', async () => {
  const options = { fontStyle: 'fangsong' }
  const held = await compose(source(), '⿺⿸尸十口', options)
  const beside = await compose(source(), '⿰⿸尸十口', options)
  expect(held.parts.map(p => p.d)).toEqual(beside.parts.map(p => p.d))
  const [, top, , bottom] = box(held.parts.slice(-1))
  expect(bottom - top).toBeGreaterThan(500)
})

it('does not turn non-enclosure built holders (stacks or overlays) into side-by-side ⿰', async () => {
  const options = { fontStyle: 'fangsong' }
  const stackHeld = await compose(source(), '⿺⿱一口口', options)
  const stackBeside = await compose(source(), '⿰⿱一口口', options)
  expect(stackHeld.parts.map(p => p.d)).not.toEqual(stackBeside.parts.map(p => p.d))
})

it('keeps the clearance of a row inside the holder and drops that of the pair', () => {
  const inside = [['a'], ['b']], earlier = [['x'], ['y']]
  const composer = {
    columns: [earlier],
    node() {
      this.columns.push(inside, [['a', 'b'], ['c']])
      return ['a', 'b', 'c']
    }
  }
  expect(Composer.prototype.besideNoFoot.call(composer, ['A', 'C'], [0, 0, 1, 1])).toEqual(['a', 'b', 'c'])
  expect(composer.columns).toEqual([earlier, inside])
})

it('leaves a held stroke in the figure of its holder', async () => {
  const options = { fontStyle: 'fangsong' }
  const held = await compose(source(), '⿺⿸尸十一', options)
  const beside = await compose(source(), '⿰⿸尸十一', options)
  expect(held.parts.map(p => p.d)).not.toEqual(beside.parts.map(p => p.d))
})

it('does not let sharedRooms hijack a roofed ⿸ frame with a tiny upper-right pocket under ⿺', async () => {
  const pocketData = {
    ...files,
    ...shards('g', Object.entries({
      // 尸 with a shallow upper-right bay (height ~0.18 of em) above its horizontal divider.
      '尸': character('尸', [[100, 0, 160, 840], [100, 780, 900, 840], [100, 560, 900, 620]]),
      '十': character('十', [[250, -80, 900, -20], [250, 170, 900, 230], [250, 420, 900, 480], [545, -80, 605, 520]]),
      '口': character('口', [[150, 0, 850, 60], [150, 740, 850, 800], [150, 0, 210, 800], [790, 0, 850, 800]]),
    })),
  }
  const src = createSource(async name => pocketData[name] === undefined ? null : Uint8Array.from(Buffer.from(pocketData[name])).buffer)
  await compose(src, '⿺⿸尸十口', { fontStyle: 'woodblock' })
  const c = new Composer(src.store(), { fontStyle: 'woodblock' })
  expect(c.sharedRooms(c.parse('⿺⿸尸十口'), c.face)).toBeNull()
})
