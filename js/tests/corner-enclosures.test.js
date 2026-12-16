import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { EM, pathMask, pathRings, pointsBox, svgPath } from '../src/geometry.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { files, records, shards } from './fixtures/small-export.js'
// Noto Sans CJK JP 2.004 (SIL OFL 1.1), Sans export 6290a89809fd.
import corners from './fixtures/sans-corner-frames.json' with { type: 'json' }
// Zhuque Fangsong 0.212, TrionesType (SIL OFL 1.1), export b53713c2da0e.
// The Fangsong ㇇ comes from the contours of 今.
import fangsong from './fixtures/fangsong-corner-strokes.json' with { type: 'json' }

function source(glyphs = corners) {
  const data = { ...files, ...shards('g', Object.entries({ ...records, ...glyphs })) }
  return createSource(async name => data[name] === undefined ? null : new Uint8Array(Buffer.from(data[name])).buffer)
}

const right = box => box[0] + box[2]
const bottom = box => box[1] + box[3]
function disjoint(parts) {
  const masks = parts.map(p => pathMask(p.d, 384))
  for (const [i, mask] of masks.entries()) for (const other of masks.slice(i + 1))
    expect(mask.some((v, j) => v && other[j])).toBe(false)
}

const nested = '⿱吅⿹⿺尤口口'
const overlay = '⿱吅⿻尤吅'
const expanded = '⿱吅⿻尤⿰口口'
for (const layout of ['composed', 'cells']) {
  test(`both spellings put the mouths below the bar on either side of 尤 in ${layout}`, async () => {
    const src = source(), opts = { layout, separate: true }
    const compact = await compose(src, overlay, opts)
    const explicit = await compose(src, expanded, opts)
    const drawing = await compose(src, nested, opts)
    expect(compact.d).toBe(drawing.d)
    expect(explicit.d).toBe(drawing.d)
    expect(compact.parts.map(p => p.leaf)).toEqual([0, 1, 2, 2])
    expect(explicit.parts.map(p => p.leaf)).toEqual([0, 1, 3, 2])
    const [, frame, east, west] = drawing.parts.map(p => p.box)
    const mid = frame[0] + frame[2] / 2
    expect(right(west)).toBeLessThan(mid)
    expect(east[0]).toBeGreaterThan(mid)
    for (const mouth of [east, west]) {
      expect(mouth[1]).toBeGreaterThan(frame[1] + frame[3] * 0.3)
      expect(bottom(mouth)).toBeLessThan(bottom(frame))
    }
    disjoint(drawing.parts)
  })
}

test('the default stack has the same ink as the overlay and retains the nested form’s extent', async () => {
  const src = source()
  const a = await compose(src, overlay)
  const b = await compose(src, nested)
  expect(a.d).toBe(b.d)
  const ordinary = new Composer(src.store(), { disableRules: ['corner-enclosures'] })
  const before = pointsBox(pathRings(svgPath(ordinary.compose(nested))).flat())
  pointsBox(pathRings(a.d).flat()).forEach((v, i) => expect(Math.abs(v - before[i])).toBeLessThan(1))
})

test('sketch retains written order and the compact 吅 owns both rooms', async () => {
  const src = source()
  const cold = await sketch(src, nested)
  await compose(src, nested)
  expect(await sketch(src, nested)).toEqual(cold)
  const [, , east, west] = cold.map(leaf => leaf.box)
  expect(right(west)).toBeLessThan(east[0])
  const compact = await sketch(src, overlay)
  expect(compact).toHaveLength(3)
  expect(compact[2].box[0]).toBeCloseTo(west[0])
  expect(right(compact[2].box)).toBeCloseTo(right(east))
  const full = await sketch(src, expanded)
  expect(full.slice(2).map(leaf => leaf.box)).toEqual([west, east])
})

for (const seq of ['⿸⿺十口口', '⿹⿸牛口口', '⿽⿹⿸⿺十口口口口']) {
  test(`${seq} gives each operand a distinct opening of the bare frame`, async () => {
    const src = source()
    const { parts } = await compose(src, seq)
    const [frame, ...boxes] = parts.map(p => p.box)
    const x = frame[0] + frame[2] / 2, y = frame[1] + frame[3] / 2
    const ops = [...seq.match(/^[⿸⿹⿺⿽]+/u)[0]].reverse()
    expect(boxes.length).toBe(ops.length)
    for (const [i, box] of boxes.entries()) {
      expect('⿸⿺'.includes(ops[i]) ? box[0] > x : right(box) < x).toBe(true)
      expect('⿸⿹'.includes(ops[i]) ? box[1] > y : bottom(box) < y).toBe(true)
    }
    disjoint(parts)
  })
}

test('empty slots keep their indices across corners', async () => {
  const { slots } = await compose(source(), '⿹⿸十⬚⬚')
  expect(slots.map(slot => slot.index)).toEqual([0, 1])
  expect(right(slots[1].box)).toBeLessThan(slots[0].box[0])
})

test('a modifier or a single cavity keeps ordinary enclosure handling', async () => {
  const src = source()
  await compose(src, nested)
  const c = new Composer(src.store())
  for (const seq of ['⿸⿸十口口', '⿹⿸口口口'])
    expect(c.sharedRooms(c.parse(seq), c.face)).toBeNull()
  expect(c.youOverlay(c.parse('⿻[1]尤吅'))).toBeNull()
})

test('a parent cell uses the same shares and retains the following leaf index', async () => {
  const src = source(), opts = { layout: 'cells', separate: true }
  const a = await compose(src, '⿰口⿱' + nested + '口', opts)
  const b = await compose(src, '⿰口⿱' + overlay + '口', opts)
  expect(b.d).toBe(a.d)
  expect(b.parts.map(p => p.leaf)).toEqual([0, 1, 2, 3, 3, 4])
})

test('both spellings cross the automatic cell threshold together', async () => {
  const src = source()
  const prefix = '⿱⿰⿰口口⿰口口'
  const a = await compose(src, prefix + nested)
  const b = await compose(src, prefix + overlay)
  expect(a.cells).toBe(true)
  expect(b.cells).toBe(true)
  expect(b.d).toBe(a.d)
})

const hooked = '⿸⿺㇇王乚'
const reversed = '⿺⿸㇇乚王'
for (const [fontStyle, glyphs] of Object.entries({ sans: corners, fangsong })) for (const layout of ['composed', 'cells']) {
  test(`㇇ meets 乚 to the left of the upper operand in ${fontStyle} ${layout} (#685)`, async () => {
    const src = source(glyphs), opts = { fontStyle, layout, separate: true }
    for (const sequence of [hooked, reversed, '⿸⿺㇇⿱口口乚']) {
      const { parts } = await compose(src, sequence, opts)
      const [head, ...inside] = parts
      const foot = sequence === reversed ? inside.shift() : inside.pop()
      expect(inside).toHaveLength(sequence.includes('口') ? 2 : 1)
      expect(parts.map((p, i) => p.leaf ?? i)).toEqual(parts.map((_, i) => i))
      const size = 384
      const a = pathMask(head.d, size), b = pathMask(foot.d, size)
      // Only the cap touches the falling stroke. The two legs diverge below it.
      const joint = a.findIndex((v, i) => v && b[i])
      expect(joint).toBeGreaterThanOrEqual(0)
      const end = a.findLastIndex((v, i) => v && b[i])
      const depth = index => ((Math.floor(index / size) + 0.5) * EM / size - foot.box[1]) / foot.box[3]
      expect(depth(joint)).toBeLessThan(0.05)
      expect(depth(end)).toBeLessThan(0.16)
      for (const body of inside) {
        expect(body.box[0]).toBeGreaterThan(right(head.box))
        expect(bottom(body.box)).toBeLessThan(bottom(foot.box))
        disjoint([body, head])
        disjoint([body, foot])
      }
    }
  })

  test(`joining ㇇ and 乚 preserves the visible extent of each spelling in ${fontStyle} ${layout}`, async () => {
    const src = source(glyphs)
    for (const sequence of [hooked, reversed]) {
      const { d } = await compose(src, sequence, { fontStyle, layout })
      const ordinary = new Composer(src.store(), { fontStyle, disableRules: ['hooked-stroke-frame'] })
      const parts = layout === 'cells' ? ordinary.cellLayout(ordinary.parse(sequence)) : ordinary.compose(sequence)
      const before = pointsBox(pathRings(svgPath(parts), 32).flat())
      pointsBox(pathRings(d, 32).flat()).forEach((v, i) => expect(Math.abs(v - before[i])).toBeLessThan(1))
    }
  })
}

test('the upper-right slot of ㇇ and 乚 is available before loading the body', async () => {
  const src = source()
  const cold = await sketch(src, hooked)
  const { slots } = await compose(src, '⿸⿺㇇⬚乚')
  expect(slots.map(s => s.index)).toEqual([0])
  expect(slots[0].box[0]).toBeGreaterThan(right(cold[0].box))
  expect(right(cold[0].box)).toBeLessThan(cold[1].box[0])
  await compose(src, hooked)
  expect(await sketch(src, hooked)).toEqual(cold)
  expect((await sketch(src, reversed)).map(leaf => leaf.box)).toEqual([cold[0].box, cold[2].box, cold[1].box])
})

test('the stroke joint requires the pair with 乚 in the lower slot', async () => {
  const src = source()
  await compose(src, hooked)
  const c = new Composer(src.store())
  for (const seq of ['⿸⿺㇇王口', '⿸⿺㇇乚王', '⿺㇇王', '⿹㇇王']) {
    expect(c.sharedRooms(c.parse(seq), c.face)?.frame.sharedFrame).not.toBe('hooked-stroke-frame')
  }
})
