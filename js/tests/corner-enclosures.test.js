import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { EM, EM_BOX, pathMask, pathRings, pointsBox, partOf, rings, svgPath } from '../src/geometry.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'
// Noto Sans CJK JP 2.004 (SIL OFL 1.1), Sans export 6290a89809fd.
import dottedVessel from './fixtures/sans-dotted-vessel.json' with { type: 'json' }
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

const yayu = '⿱吅⿹⿷尤口口'
const dotless = '⿱吅⿹⿷尢口口'

test('雅余 puts the right mouth in the hook and the left mouth below the short sweep', async () => {
  const src = source()
  const ordinary = await compose(src, overlay)
  for (const ids of [yayu, dotless]) {
    const result = await compose(src, ids)
    expect(result.d).not.toBe(ordinary.d)
    const [, frame, east, west] = result.parts
    const [bar, sweep, hook, dot] = pathRings(frame.d).map(ring => {
      const [x0, y0, x1, y1] = pointsBox(ring)
      return [x0, EM_BOX[3] - y1, x1, EM_BOX[3] - y0]
    })
    expect(right(west.box)).toBeLessThan(hook[0])
    expect(east.box[0]).toBeGreaterThan(hook[0])
    expect(right(east.box)).toBeLessThan(hook[2])
    expect(east.box[1]).toBeGreaterThan(bar[3])
    expect(bottom(east.box)).toBeLessThan(bottom(west.box))
    expect(sweep[3]).toBeGreaterThan(west.box[1])
    expect(sweep[3]).toBeLessThan(west.box[1] + .2 * west.box[3])
    if (ids === yayu) {
      expect(dot[0]).toBeGreaterThan(bar[2])
      expect(dot[3]).toBeLessThan(east.box[1])
    } else expect(dot).toBeUndefined()
    disjoint([frame, east])
    disjoint([result.parts[0], east, west])
    const baseline = new Composer(src.store(), { disableRules: ['multiple-openings'] })
    baseline.readingQiReference = true
    const before = pointsBox(pathRings(svgPath(baseline.compose(ids))).flat())
    pointsBox(pathRings(result.d).flat()).forEach((v, i) => expect(Math.abs(v - before[i])).toBeLessThan(1))
  }
})

test('雅余 extends the openings without stretching the Sans bars or hook tip', async () => {
  const src = source({ ...corners, 器: { G: dottedVessel } })
  const vessel = partOf(dottedVessel)
  const nativeBar = pointsBox(rings(vessel.contours, vessel.contours.map(c => c.light), 16)[4])
  const weight = nativeBar[3] - nativeBar[1]
  for (const ids of [yayu, dotless]) {
    const [, frame, east, west] = (await compose(src, ids)).parts
    const [bar, , hook] = pathRings(frame.d)
    const [, low, , high] = pointsBox(bar)
    expect(Math.abs(high - low - weight)).toBeLessThan(6)
    for (const mouth of [west, east]) {
      const mask = pathMask(mouth.d, EM)
      const x = Math.floor(mouth.box[0] + mouth.box[2] / 2)
      let ink = 0
      for (let i = x; i < mask.length; i += EM) if (mask[i]) ink++
      expect(Math.abs(ink / 2 - (high - low))).toBeLessThan(5)
    }
    // Take a horizontal slice through the stem and the upturned end.
    const [left, base, right, top] = pointsBox(hook)
    const row = Math.floor(EM_BOX[3] - base - .23 * (top - base))
    const mid = Math.floor((left + right) / 2)
    const pixels = pathMask(frame.d, EM).subarray(row * EM, (row + 1) * EM)
    const stem = pixels.slice(0, mid).filter(Boolean).length
    const tip = pixels.slice(mid).filter(Boolean).length
    expect(stem).toBeGreaterThan(0)
    expect(Math.abs(tip / stem - 1)).toBeLessThan(.17)
  }
})

test('雅余 keeps written leaf order across editor layouts and cold sketches', async () => {
  for (const [ids, leaves] of [
    [yayu, '吅尤口口'], [dotless, '吅尢口口'],
    ['⿱吅⿸⿺𠂇丶⿺𠮜口', '吅𠂇丶𠮜口'], ['⿱吅⿸𠂇⿺𠮜口', '吅𠂇𠮜口'],
    ['⿱吅⿸⿺古丶⿺乚口', '吅古丶乚口'], ['⿱吅⿺⿸古⿺乚口丶', '吅古乚口丶'],
  ]) {
    const src = source()
    const boxes = await sketch(src, ids)
    const whole = await compose(src, ids)
    expect(boxes.map(p => p.box)).toEqual(whole.parts.map(p => p.box))
    for (const layout of ['composed', 'cells']) {
      const edited = await compose(src, ids, { separate: true, layout })
      expect(edited.parts.map(p => p.origin)).toEqual([...leaves].map(ch => ch + ' in 器'))
      expect(edited.parts.map((p, i) => p.leaf ?? i)).toEqual([...leaves].map((_, i) => i))
      expect(edited.d).toBe(whole.d)
    }
  }
})

test('雅余 leaves neighboring mouths and incomplete enclosures alone', async () => {
  const src = source()
  const drawing = await compose(src, '⿰' + yayu + '口', { layout: 'cells', separate: true })
  expect(drawing.parts.map(p => p.leaf)).toEqual([0, 1, 2, 3, 4])
  expect(drawing.parts[1].origin).toBe('尤 in 器')
  expect((await compose(src, '⿹⿷尤口口')).origins).not.toContain('尤 in 器')
  await expect(compose(src, '⿱吅⿹⿷尢口')).rejects.toThrow()
})

test('雅余 preserves both mouths when 吅 is available only as a decomposition', async () => {
  const src = source({ ...corners, 吅: { s: '⿰口口' } })
  const result = await compose(src, yayu)
  expect(pathRings(result.parts[0].d)).toHaveLength(4)
})

test('雅余 can draw the dotless frame from 尤 alone', async () => {
  const sparse = { ...corners }
  delete sparse.尢
  const src = source(sparse)
  for (const ids of [dotless, '⿱吅⿸𠂇⿺𠮜口']) {
    const result = await compose(src, ids)
    expect(result.parts[0].origin).toBe('吅 in 器')
    expect(pathRings(result.d)).toHaveLength(11)
  }
})

test('overlaid strokes leave the mouth openings clear and preserve the written leaves', async () => {
  const glyphs = {
    ...corners, 器: { G: dottedVessel },
    厶: character('厶', [[100, 50, 850, 130], [100, 130, 180, 700], [760, 130, 850, 360]]),
    㗊: character('㗊', [[80, 60, 880, 800]]),
    丄: character('丄', [[450, 120, 520, 800], [80, 60, 880, 120]]),
    七: character('七', [[70, 420, 920, 480], [360, 60, 430, 810], [430, 60, 910, 110]]),
    丨: character('丨', [[410, 50, 510, 850]]),
  }
  for (const [ids, leaves] of [
    ['⿱吅⿻尢吅', '吅尢吅'], ['⿱吅⿷尤口', '吅尤口'], ['⿱吅⿷尢厶', '吅尢厶'],
    ['⿻十㗊', '十㗊'], ['⿱⿻丄吅吅', '丄吅吅'], ['⿻㗊⿻丨七', '㗊丨七'],
  ]) {
    const cold = await sketch(source(glyphs), ids)
    const src = source(glyphs), drawing = await compose(src, ids)
    expect(drawing.origins).toEqual([...leaves].map(ch => ch + ' in 器'))
    expect(cold.map(p => p.box)).toEqual(drawing.parts.map(p => p.box))
    if (ids === '⿻㗊⿻丨七') {
      for (const stroke of drawing.parts.slice(1)) disjoint([drawing.parts[0], stroke])
    } else disjoint(drawing.parts)
    for (const layout of ['composed', 'cells']) {
      const edited = await compose(src, ids, { layout, separate: true })
      expect(edited.d).toBe(drawing.d)
      expect(edited.parts.map((p, i) => p.leaf ?? i)).toEqual([...leaves].map((_, i) => i))
    }
  }
})
