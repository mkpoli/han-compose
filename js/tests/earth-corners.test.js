import { expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { commands, makePart, pointsBox } from '../src/geometry.js'
import { compose, createSource, sketch } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const source = () => {
  const base = (ch, cross, foot, crossY = 440) => ({
    ...character(ch, [
      [470, 0, 530, 820], [500 - cross, crossY, 500 + cross, crossY + 55], [500 - foot, 0, 500 + foot, 55],
    ]),
    sg: [['s0', [0]], ['s1', [1]], ['s2', [2]]],
  })
  const zuo = {
    ...character('坐', [
      [470, 0, 530, 820], [140, 220, 860, 275], [60, 0, 940, 55],
      [70, 340, 410, 760], [560, 340, 910, 760],
    ]),
    sg: [['s0', [0]], ['s1', [1]], ['s2', [2]], ['s3', [3]], ['s4', [4]]],
  }
  const ban = {
    ...character('半', [
      [470, 0, 530, 820], [160, 420, 840, 475], [80, 200, 920, 255],
      [150, 560, 330, 800], [650, 560, 850, 800],
    ]),
    sg: [['s0', [0]], ['s1', [1]], ['s2', [2]], ['s3', [3]], ['s4', [4]]],
  }
  const data = { ...files, ...shards('g', Object.entries({
    ...records, 土: base('土', 300, 440), 士: base('士', 440, 300), 坐: zuo, 半: ban, 吅: { s: '⿰口口' }, 測: { s: '⿰口⿱口口' },
  })) }
  return createSource(async name => data[name] === undefined ? null : new Uint8Array(Buffer.from(data[name])).buffer)
}

for (const base of ['土', '士']) {
  it(`puts a pair in the two upper openings of ${base}`, async () => {
    const src = source()
    for (const row of ['⿰口口', '吅']) {
      const seq = '⿻' + row + base
      const cold = await sketch(src, seq)
      const { parts } = await compose(src, seq, { separate: true })
      expect(parts).toHaveLength(3)
      const [left, right, frame] = parts.map(p => p.box)
      expect(left[0] + left[2]).toBeLessThan(frame[0] + frame[2] / 2)
      expect(right[0]).toBeGreaterThan(frame[0] + frame[2] / 2)
      for (const corner of [left, right]) {
        // 坐-referenced rooms sit cleanly above the lowered crossbar with generous height (~40%+ of frame).
        expect(corner[1] + corner[3]).toBeLessThan(frame[1] + 0.68 * frame[3])
        expect(corner[3]).toBeGreaterThan(frame[3] * 0.35)
      }
      expect(await sketch(src, seq)).toEqual(cold)
      if (row === '吅') expect(parts.map(p => p.leaf)).toEqual([0, 0, 1])
      expect(parts[2].origin).toBe(base === '土' ? '土 from 坐' : 'glyph 士')
    }
    const { parts } = await compose(src, '⿱⿰口口' + base, { separate: true })
    expect(parts[0].box[1] + parts[0].box[3]).toBeLessThanOrEqual(parts.at(-1).box[1])
  })
}

it('falls back to lowering native 土 when 坐 is excluded', async () => {
  const { parts } = await compose(source(), '⿻吅土', { separate: true, exclude: ['坐'] })
  expect(parts).toHaveLength(3)
  expect(parts[2].origin).toBe('glyph 土')
  // Rooms remain generous (~40%+ of frame height) after lowering standalone 土's crossbar.
  const [left, right, frame] = parts.map(p => p.box)
  expect(left[3]).toBeGreaterThan(frame[3] * 0.35)
  expect(right[3]).toBeGreaterThan(frame[3] * 0.35)
})

it('preserves stroke groups and heavy-master bar thicknesses when lowering or cutting from 坐', async () => {
  const src = source()
  await compose(src, '⿻吅土', { separate: true })
  const c = new Composer(src.store())
  expect(c.earthReference().tuPart.strokes).toHaveLength(3)

  // Variable-font 士 whose heavy master bars are thicker (140 units) and extend beyond light y0/y1.
  const rect = (x0, y0, x1, y1) => Float64Array.from([x0, y0, x0, y1, x1, y1, x1, y0])
  const heavyShi = makePart([
    { ops: commands('MLLL'), light: rect(470, 0, 530, 820), heavy: rect(430, -30, 570, 850) },
    { ops: commands('MLLL'), light: rect(60, 440, 940, 495), heavy: rect(40, 410, 960, 550) },
    { ops: commands('MLLL'), light: rect(200, 0, 800, 55), heavy: rect(180, -30, 820, 110) },
  ])
  heavyShi.strokes = [['s0', [0]], ['s1', [1]], ['s2', [2]]]
  const lowered = c.lowerEarthBar(heavyShi, 0.30)
  expect(lowered.strokes).toEqual(heavyShi.strokes)
  const heavyBot = pointsBox(lowered.contours[2].heavy)
  const heavyMid = pointsBox(lowered.contours[1].heavy)
  // Both heavy bars keep their original 140-unit thickness (within raster quantization, no clamping).
  expect(Math.abs((heavyBot[3] - heavyBot[1]) - 140)).toBeLessThan(5)
  expect(Math.abs((heavyMid[3] - heavyMid[1]) - 140)).toBeLessThan(5)
  expect(heavyMid[1]).toBeLessThan(320)
})

it('cuts paired 丷 strokes from native 半 with aspect preserved on one leaf', async () => {
  const { parts } = await compose(source(), '⿻丷土', { separate: true })
  expect(parts).toHaveLength(3)
  expect(parts.map(p => p.leaf)).toEqual([0, 0, 1])
  expect(parts[0].origin).toBe('丷 from 半')
  expect(parts[1].origin).toBe('丷 from 半')
  // Uniform scaling preserves 半's dot aspect ratio (~180/240 = 0.75) instead of stretching to fill the room.
  const [left, right] = parts.map(p => p.box)
  expect(left[2] / left[3]).toBeCloseTo(180 / 240, 1)
  expect(right[2] / right[3]).toBeCloseTo(200 / 240, 1)
})

it('keeps every piece of a compact compound row on the same editable leaf', async () => {
  const { parts } = await compose(source(), '⿻測土', { separate: true })
  expect(parts.map(p => p.leaf)).toEqual([0, 0, 0, 1])
})
