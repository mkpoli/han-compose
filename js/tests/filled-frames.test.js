import { expect, it } from 'bun:test'
import { raisedInside } from '../src/filled-frames.js'
import { compose, createSource } from '../src/loader.js'
import { character, files, records, shards } from './fixtures/small-export.js'

const box = (x0, y0, x1, y1) => [x0, y0, x1, y0, x1, y1, x0, y1]
// 両 in bars 80 wide: the top bar, 冂 with a hook, the middle stroke and 山 down to 200.
const top = box(0, 920, 1000, 1000), middle = box(460, 200, 540, 1000)
const frame = [60, 0, 140, 0, 140, 680, 860, 680, 860, 80, 720, 80, 720, 0, 940, 0, 940, 760, 60, 760]
const shan = [box(240, 160, 320, 560), box(680, 160, 760, 560), box(240, 200, 760, 280)]
const rings = [top, frame, middle, ...shan]

it('raises the inside of the frame and leaves the room below it', () => {
  const { rise, within, room } = raisedInside(rings, true)
  expect(shan.map(within)).toEqual([true, true, true])
  expect([top, frame, middle].map(within)).toEqual([false, false, false])
  // The bar under 山 keeps its thickness, and the legs, the hook and the top stay.
  expect(rise(500, 200, true)).toBeCloseTo(rise(500, 280, true), 5)
  expect(rise(460, 200)).toBeGreaterThan(200)
  for (const ring of [top, frame]) for (let i = 0; i < ring.length; i += 2) expect(rise(ring[i], ring[i + 1])).toBe(0)
  const low = 160 + rise(240, 160, true)
  expect(room[3]).toBeLessThan(low)
  expect(room[3] - room[1]).toBeGreaterThan(0.35 * 680)
  expect(room[0]).toBeGreaterThan(140)
  // Beside the hook, whose tip stands at 720.
  expect(room[2]).toBeLessThan(720)
  expect(room[2] - room[0]).toBeGreaterThan(0.8 * 580)
})

it('leaves a frame alone that holds nothing', () => {
  expect(raisedInside([top, frame], true)).toBeNull()
})

it('sets the held part under the raised inside, clear of it', async () => {
  const bars = character('両', [[0, 920, 1000, 1000], [60, 0, 140, 760], [860, 0, 940, 760], [60, 680, 940, 760], [460, 200, 540, 1000],
    [240, 160, 320, 560], [680, 160, 760, 560], [240, 200, 760, 280]])
  const map = { ...files, ...shards('g', Object.entries({ ...records, 両: bars, 口: character('口', [[100, 0, 900, 800]]) })) }
  const source = createSource(async name => map[name] === undefined ? null : new Blob([map[name]]).arrayBuffer())
  const { parts } = await compose(source, '⿵両口', { fontStyle: 'fangsong' })
  const reach = d => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(m => [+m[1], +m[2]])
  const held = reach(parts.at(-1).d), top = Math.min(...held.map(p => p[1])), left = Math.min(...held.map(p => p[0])), right = Math.max(...held.map(p => p[0]))
  // The path has y down: whatever hangs between the legs ends above the held part.
  const inner = reach(parts[0].d).filter(p => p[0] > left && p[0] < right && p[1] < top + 1000)
  expect(Math.max(...inner.map(p => p[1]))).toBeLessThan(top)
})
