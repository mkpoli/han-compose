import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { pathMask, pathRings, pointsBox, svgPath } from '../src/geometry.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const bar = y => [100, y, 900, y + 60]
const stem = x => [x, 0, x + 60, 800]
const walls = [stem(100), stem(840)]
const middle = stem(470)
const bars = [bar(0), bar(370), bar(740)]
const frames = {
  日: character('日', [...walls, ...bars]),
  田: character('田', [...walls, ...bars, middle]),
  山: character('山', [...walls, middle, bar(0)]),
  '⺵': character('⺵', [...walls, middle, bar(740)]),
  彐: character('彐', [...bars, stem(840)]),
  丰: character('丰', [...bars, middle]),
  井: character('井', [stem(330), stem(610), bar(230), bar(510)]),
}
function source() {
  const data = { ...files, ...shards('g', Object.entries({ ...records, ...frames })) }
  return createSource(async name => data[name] === undefined ? null : new Uint8Array(Buffer.from(data[name])).buffer)
}

function separateInk(parts) {
  const ink = new Uint8Array(384 * 384)
  for (const part of parts) {
    const mask = pathMask(part.d, 384)
    expect(mask.some((p, i) => p && ink[i])).toBe(false)
    mask.forEach((p, i) => { ink[i] |= p })
  }
}

const before = (a, b, axis) => expect(a[axis] + a[axis + 2]).toBeLessThan(b[axis])
for (const layout of ['composed', 'cells']) {
  test(`four successive operands fill 田 in column order in ${layout}`, async () => {
    const { parts } = await compose(source(), '⿴⿴⿴⿴田口口口口', { layout, separate: true })
    expect(parts.map((p, i) => p.leaf ?? i)).toEqual([0, 1, 2, 3, 4])
    const [, tl, bl, tr, br] = parts.map(p => p.box)
    before(tl, bl, 1)
    before(tr, br, 1)
    before(tl, tr, 0)
    before(bl, br, 0)
    separateInk(parts)
  })
}

for (const [seq, axis] of [
  ['⿴⿴日口口', 1], ['⿶⿶山口口', 0], ['⿵⿵⺵口口', 0], ['⿼⿼彐口口', 1],
  ['⿷⿼井口口', 0], ['⿵⿶井口口', 1],
]) {
  test(`${seq} uses distinct openings in the sketch and finished drawing`, async () => {
    const src = source()
    const cold = await sketch(src, seq)
    const { parts, d } = await compose(src, seq, { separate: true })
    expect(await sketch(src, seq)).toEqual(cold)
    for (const [, a, b] of [cold, parts]) before(a.box, b.box, axis)
    expect(parts.map((p, i) => p.leaf ?? i)).toEqual([0, 1, 2])
    separateInk(parts)
    const ordinary = new Composer(src.store(), { disableRules: ['multiple-openings'], separate: true })
    const bounds = pointsBox(pathRings(svgPath(ordinary.compose(seq))).flat())
    pointsBox(pathRings(d).flat()).forEach((v, i) => expect(Math.abs(v - bounds[i])).toBeLessThan(1))
  })
}

for (const op of ['⿸', '⿺', '⿹', '⿽']) {
  test(`repeating ${op} stays on the requested side of the upright`, async () => {
    const { parts } = await compose(source(), op + op + '丰口口')
    const [frame, a, b] = parts.map(p => p.box)
    const mid = frame[0] + frame[2] / 2
    for (const box of [a, b]) expect('⿸⿺'.includes(op) ? box[0] > mid : box[0] + box[2] < mid).toBe(true)
    before(a, b, 1)
    separateInk(parts)
  })
}

test('an explicit opening has priority over an earlier unnumbered operand', async () => {
  const src = source()
  for (const seq of ['⿴[0]⿴[1]日口日', '⿴[0]⿴日口日', '⿴⿴[1]日口日']) {
    const { parts } = await compose(src, seq, { separate: true })
    expect(parts.map((p, i) => p.leaf ?? i)).toEqual([0, 1, 2])
    before(parts[2].box, parts[1].box, 1)
    separateInk(parts)
  }
})

test('open slots retain their written indices', async () => {
  const { slots } = await compose(source(), '⿴⿴日⬚⬚')
  expect(slots.map(s => s.index)).toEqual([0, 1])
  before(slots[0].box, slots[1].box, 1)
})

test('conflicting indices and insufficient openings fall back to ordinary composition', async () => {
  const src = source()
  await compose(src, '⿴⿴日口口')
  const c = new Composer(src.store())
  for (const seq of ['⿴[1]⿴[1]日口口', '⿴[2]⿴日口口', '⿴⿴⿴日口口口', '⿴⿴口口口', '⿴⿴⿰日口口口'])
    expect(c.sharedRooms(c.parse(seq), c.face)).toBeNull()
})

test('a mixed corner and enclosure reserve the corner’s quadrant in either order', async () => {
  const src = source()
  for (const seq of ['⿴⿸田口口', '⿸⿴田口口']) {
    const { parts } = await compose(src, seq)
    const [, first, second] = parts.map(p => p.box)
    const [tl, br] = seq.startsWith('⿸') ? [first, second] : [second, first]
    before(tl, br, 0)
    before(tl, br, 1)
    separateInk(parts)
  }
})

test('four open bays stay separate from the counter between the bars of 井', async () => {
  const { parts } = await compose(source(), '⿵⿶⿷⿼⿴井口口口口口', { separate: true, layout: 'composed' })
  const [, center, left, right, top, bottom] = parts.map(p => p.box)
  before(left, center, 0)
  before(center, right, 0)
  before(top, center, 1)
  before(center, bottom, 1)
  separateInk(parts)
})

test('a sibling whose outline has not loaded leaves the same openings in a cold sketch', async () => {
  const src = source(), seq = '⿰木⿴⿴日口口'
  const cold = await sketch(src, seq)
  await compose(src, seq)
  expect(await sketch(src, seq)).toEqual(cold)
  before(cold[2].box, cold[3].box, 1)
})
