import { expect, test } from 'bun:test'
import { fill, pathRings, pointsBox, union } from '../src/geometry.js'
import { compose, createSource } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'
import outlines from './fixtures/gu.json' with { type: 'json' }

const ten = character('十', [[80, 350, 920, 420], [465, -20, 535, 810]])
const source = G => {
  const entries = { ...records, '⿱十口': { k: '⿱十口', e: '古' }, 'ˊ': character('ˊ', [[200, 200, 400, 400]]), 十: ten, 古: { k: '古', s: '⿱十口', G, ink: 5000, o: G.p.length, nl: G.p.length } }
  const data = { ...files, ...shards('g', Object.entries(entries)) }
  return createSource(async path => data[path] && new Uint8Array(Buffer.from(data[path])).buffer)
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
