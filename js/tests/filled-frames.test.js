import { expect, it } from 'bun:test'
import { heldBox, raisedInside } from '../src/filled-frames.js'
import { compose, createSource } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const box = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1]
// 両 in bars 80 wide: the top bar, 冂 with a hook, the middle stroke and 山 down to 200.
const top = box(0, 920, 1000, 1000), middle = box(460, 200, 540, 1000)
const frame = [60, 0, 140, 0, 140, 680, 860, 680, 860, 80, 720, 80, 720, 0, 940, 0, 940, 760, 60, 760]
const shan = [box(240, 160, 320, 560), box(680, 160, 760, 560), box(240, 200, 760, 280)]
const rings = [top, frame, middle, ...shan]

it('raises the inside of the frame and leaves the room below it', () => {
  const { move, within, room } = raisedInside(rings, true)
  expect(shan.map(within)).toEqual([true, true, true])
  expect([top, frame, middle].map(within)).toEqual([false, false, false])
  // The bar under 山 keeps its thickness, the crossbar lifts rigidly, and the top and feet stay.
  expect(move(500, 200, true)[1]).toBeCloseTo(move(500, 280, true)[1], 5)
  expect(move(460, 200)[1]).toBeGreaterThan(200)
  for (const [x, y] of [[0, 920], [1000, 1000], [60, 0], [140, 0]]) expect(move(x, y)).toEqual([0, 0])
  expect(move(140, 680)[1]).toBeGreaterThan(0)
  expect(move(140, 680)[1]).toBeCloseTo(move(140, 760)[1], 5)
  expect(move(860, 680)[1]).toBeCloseTo(move(940, 760)[1], 5)
  // The room spans the legs and holds over two fifths of the height.
  expect(room[3]).toBeLessThan(160 + move(240, 160, true)[1])
  expect((room[3] - room[1]) / 680).toBeGreaterThan(0.42)
  expect(room[0] - 140).toBeCloseTo(860 - room[2], 5)
  expect(room[2] - room[0]).toBeGreaterThan(0.88 * 720)
})

it('makes a high hook small and sets the room above it', () => {
  const high = [60, 0, 140, 0, 140, 680, 860, 680, 860, 80, 800, 80, 700, 240, 720, 0, 940, 0, 940, 760, 60, 760]
  const { move, room } = raisedInside([top, high, middle, ...shan], true)
  const [right, up] = move(700, 240)
  expect(240 + up).toBeLessThan(0.17 * 680)
  expect(240 + up).toBeLessThan(room[1])
  expect(right).toBeGreaterThan(0)
  expect(move(940, 0)).toEqual([0, 0])
})

it('widens the held part about the middle of its room', () => {
  expect(heldBox([300, 0, 500, 200], [100, 0, 900, 200])).toEqual([376, 0, 624, 200])
  expect(heldBox([300, 0, 500, 200], [380, 0, 620, 200])).toEqual([380, 0, 620, 200])
  expect(heldBox([480, 0, 520, 200], [100, 0, 900, 200])).toEqual([480, 0, 520, 200])
})

it('preserves the vertical thickness of short standalone inside strokes such as 雨 dots', () => {
  const dots = [box(220, 480, 360, 560), box(220, 240, 360, 320), box(640, 480, 780, 560), box(640, 240, 780, 320)]
  const raised = raisedInside([top, frame, middle, ...dots], false)
  expect(raised).not.toBeNull()
  const span = /** @type {[number, number]} */ ([240, 320])
  const newH = (320 + raised.move(290, 320, true, span)[1]) - (240 + raised.move(290, 240, true, span)[1])
  expect(newH).toBeGreaterThanOrEqual(0.84 * 80)
})

it('treats slightly unequal paired strokes symmetrically and keeps shallow barred interiors rigid', () => {
  const pair = [box(220, 200, 360, 449), box(640, 200, 780, 455)]
  const paired = raisedInside([top, frame, middle, ...pair], false)
  expect(paired).not.toBeNull()
  const hL = (449 + paired.move(290, 449, true, [200, 449])[1]) - (200 + paired.move(290, 200, true, [200, 449])[1])
  const hR = (455 + paired.move(710, 455, true, [200, 455])[1]) - (200 + paired.move(710, 200, true, [200, 455])[1])
  expect(Math.abs(hL - hR)).toBeLessThan(10)

  const lowFrame = [60, 0, 140, 0, 140, 500, 860, 500, 860, 80, 720, 80, 720, 0, 940, 0, 940, 580, 60, 580]
  const shallow = raisedInside([top, lowFrame, box(460, 280, 540, 1000), box(240, 280, 320, 460), box(680, 280, 760, 460), box(240, 280, 760, 340)], true)
  expect(shallow).not.toBeNull()
  expect((340 + shallow.move(400, 340, true)[1]) - (280 + shallow.move(400, 280, true)[1])).toBeCloseTo(60, 5)
})

it('leaves a frame alone that holds nothing', () => {
  expect(raisedInside([top, frame], true)).toBeNull()
})

it('keeps the room below the lowest raised inside stroke on a slanted frame', () => {
  const slant = (ring, onlyHigh = false) => ring.map((v, i) =>
    i % 2 === 1 && (!onlyHigh || v >= 680) ? v + 0.2 * (ring[i - 1] - 500) : v)
  const slantedFrame = slant(frame, true)
  const slantedShan = shan.map(r => slant(r))
  const raised = raisedInside([top, slantedFrame, middle, ...slantedShan], true)
  expect(raised).not.toBeNull()
  for (const ring of slantedShan) {
    for (let i = 0; i < ring.length; i += 2) {
      const [x, y] = [ring[i], ring[i + 1]]
      expect(y + raised.move(x, y, true)[1]).toBeGreaterThan(raised.room[3])
    }
  }
})

// 両 in bars, and 口 as a plain box.
const barred = () => {
  const bars = character('両', [[0, 920, 1000, 1000], [60, 0, 140, 760], [860, 0, 940, 760], [60, 680, 940, 760], [460, 200, 540, 1000],
    [240, 160, 320, 560], [680, 160, 760, 560], [240, 200, 760, 280]])
  const map = { ...files, ...shards('g', Object.entries({ ...records, 両: bars, 口: character('口', [[100, 0, 900, 800]]) })) }
  const source = createSource(async name => map[name] === undefined ? null : new Blob([map[name]]).arrayBuffer())
  return source
}
const reach = d => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [+m[1], +m[2]])

it('raises the inside for a run of parts in one frame too', async () => {
  const alone = (await compose(barred(), '⿵両口', { fontStyle: 'fangsong' })).parts, bare = (await compose(barred(), '両', { fontStyle: 'fangsong' })).parts
  expect(alone[0].d).not.toBe(bare[0].d)
  for (const text of ['⿵⿵両口口', '⿸⿵両口口']) {
    const run = (await compose(barred(), text, { fontStyle: 'fangsong' })).parts
    expect(run).toHaveLength(3)
    expect(run[0].d).not.toBe(bare[0].d)
  }
})

it('sets the held part under the raised inside, clear of it', async () => {
  const { parts } = await compose(barred(), '⿵両口', { fontStyle: 'fangsong' })
  const held = reach(parts.at(-1).d), top = Math.min(...held.map(p => p[1])), left = Math.min(...held.map(p => p[0])), right = Math.max(...held.map(p => p[0]))
  // The path has y down: whatever hangs between the legs ends above the held part.
  const inner = reach(parts[0].d).filter(p => p[0] > left && p[0] < right && p[1] < top + 1000)
  expect(Math.max(...inner.map(p => p[1]))).toBeLessThan(top)
})
