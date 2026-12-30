import { expect, test } from 'bun:test'
import { fill, pathRings, pointsBox, union } from '../src/geometry.js'
import { compose, createSource } from '../src/loader.js'
import { character, files, records, shardOf, shards } from './fixtures/small-export.js'
import outlines from './fixtures/gu.json' with { type: 'json' }

const ten = character('十', [[80, 350, 920, 420], [465, -20, 535, 810]])
const source = (G, unavailable = false) => {
  const entries = {
    ...records, 十: ten, 'ˊ': character('ˊ', [[200, 200, 400, 400]]),
    古: { k: '古', G, ink: 5000, o: G.p.length, nl: G.p.length },
  }
  // An export that already names 古 as the identity needs that shard for ordinary layout too.
  if (!unavailable) {
    entries.古.s = '⿱十口'
    entries['⿱十口'] = { k: '⿱十口', e: '古' }
  }
  const data = { ...files, ...shards('g', Object.entries(entries)) }
  return createSource(async path => {
    if (unavailable && path === shardOf('g', '古')) throw new Error('missing shard')
    return data[path] && new Uint8Array(Buffer.from(data[path])).buffer
  })
}
const ink = drawing => {
  const rings = pathRings(drawing.d, 32)
  const box = union(rings.map(pointsBox))
  return { box, mask: fill(rings, 512, box) }
}

for (const [fontStyle, glyph] of Object.entries(outlines)) {
  test(fontStyle + ' partitions native 古 at the stem without resizing the editable stack', async () => {
    const options = { fontStyle, separate: true }
    const src = source(glyph)
    const before = await compose(source(ten.G), '⿱十口', options)
    const after = await compose(src, '⿱十口', options)
    const native = await compose(src, '古', options)
    expect(before.origins).not.toContain('host 古')
    expect(after.origins).toEqual(['host 古', 'host 古'])
    if (fontStyle === 'sans' || fontStyle === 'serif') {
      expect(after.parts.map(p => p.strokes.map(([id]) => id))).toEqual([[0, 1], [2, 3, 4]])
    }
    const { mask, box } = ink(after)
    const baseline = ink(before).box
    box.forEach((edge, i) => expect(Math.abs(edge - baseline[i])).toBeLessThan(0.2))
    const reference = ink(native).mask
    const different = mask.reduce((n, pixel, i) => n + (pixel !== reference[i] ? 1 : 0), 0)
    expect(different / mask.length).toBeLessThan(0.001)
  })
}

test('a tone mark beside 古 stays outside the two editable pieces', async () => {
  const src = source(outlines.sans)
  const native = await compose(src, '⿱十口ˊ')
  expect(native.origins).toEqual(['glyph 古', 'mark ˊ'])
  const editable = await compose(src, '⿱十口ˊ', { separate: true })
  expect(editable.origins).toEqual(['host 古', 'host 古', 'mark ˊ'])
})

test('an unavailable 古 shard leaves the ordinary stack drawable', async () => {
  const drawn = await compose(source(outlines.sans, true), '⿱十口', { separate: true })
  expect(drawn.origins).toEqual(['glyph 十', 'glyph 口'])
})
