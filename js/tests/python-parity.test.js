import { expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { commands, makePart, placed } from '../src/geometry.js'
import { inkOverlap } from '../src/interlock-space.js'
import { character, constants } from './fixtures/small-export.js'

const box = [[100, 0, 900, 800]]
const records = {
  口: character('口', box), 南: character('南', box), 艹: character('艹', box), 勹: character('勹', box),
  喃: { ...character('喃', box), s: '⿰口南' },
  '⿰口南': { e: '喃' },
  𬞑: { ...character('𬞑', box), s: '⿱艹喃' },
  '⿱艹喃': { e: '𬞑' },
}
const composer = new Composer({ manifest: { constants, spelled: [], rooms: { '⿹\t勹': [0.2, 0.1, 0.8, 0.7] } }, layout: null,
  rec: key => records[key] ?? null, hosts: () => [], places: () => [] })

test('an operand that spells a drawn character is read as that character', () => {
  expect(composer.joined(['⿱', '艹', ['⿰', '口', '南']])).toEqual(['⿱', '艹', '喃'])
  expect(composer.joined(['⿱', '艹', ['⿰', '南', '口']])).toEqual(['⿱', '艹', ['⿰', '南', '口']])
  expect(composer.joined('喃')).toBe('喃')
})

test('a character written with an operand spelled out is drawn as its glyph', () => {
  expect(composer.compose('⿱艹⿰口南').map(part => part.origin)).toEqual(['glyph 𬞑'])
})

test('an enclosed part stays in the room of an enclosing part cut from a host', () => {
  const cut = [{ origin: 'learned 匐', target: [0, 0, 1000, 1000] }]
  // A box hanging out of the foot is moved up into the room, at its own size.
  expect(composer.keptRoom('⿹', '勹', cut, [300, -100, 700, 300])).toEqual([300, 100, 700, 500])
  // One larger than the room shrinks about its centre first.
  const shrunk = composer.keptRoom('⿹', '勹', cut, [0, 0, 1000, 1000])
  expect(shrunk[2] - shrunk[0]).toBeCloseTo(600)
  expect(shrunk[3] - shrunk[1]).toBeCloseTo(600)
  // No room where the enclosing part is its own glyph, or the export lists none for it.
  expect(composer.keptRoom('⿹', '勹', [{ origin: 'glyph 勹', target: [0, 0, 1000, 1000] }], [300, -100, 700, 300])).toBe(null)
  expect(composer.keptRoom('⿴', '囗', cut, [300, -100, 700, 300])).toBe(null)
})

test('layout prediction falls back to a positional form with table entries in that place', () => {
  const zero = Array.from({ length: 71 }, () => 0)
  const rows = 1 + 2 * 81, data = new Float32Array(rows * 8)
  data[1 * 8 + 0] = 1
  data[(1 + 81) * 8 + 4] = 1
  const layout = {
    ops: ['⿰'],
    shape: 71,
    defaults: { L: [0, 0, 500, 800], R: [500, 0, 1000, 800] },
    // Single linear seed whose first output reads operand 0's mean x0, and fifth reads operand 1's mean x0.
    seeds: [[{ w: { rows, cols: 8, data }, b: new Float32Array(8) }]],
  }
  const recs = {
    金: { ...character('金', box), a: { L: ['釒'] }, o: 8, f: zero },
    釒: { ...character('釒', box), u: { L: [[40, 0, 420, 800], [10, 5, 15, 5], 324] }, o: 8, f: zero },
    言: { ...character('言', box), e: '訁', u: { R: [[460, 0, 960, 800], [10, 5, 15, 5], 10] }, o: 7, f: zero },
    訁: { ...character('訁', box), u: { L: [[45, 0, 445, 800], [12, 9, 27, 4], 222] }, o: 5, f: zero },
  }
  const c = new Composer({ manifest: { constants, spelled: [] }, layout,
    rec: key => recs[key] ?? null, hosts: () => [], places: () => [] })
  // 金 on the left falls back to 釒's usual L box; 言 on the right keeps 言's usual R box despite e: 訁.
  const [left, right] = c.predict('⿰', ['金', '言'])
  expect(left[0]).toBeCloseTo(40, 3)
  expect(right[0]).toBeCloseTo(460, 3)
})

test('closed leaves a bar-topped body with a flaring leg alone and closes a peaked foot', () => {
  const poly = pts => ({ ops: commands('M' + 'L'.repeat(pts.length / 2 - 1)), light: Float64Array.from(pts), heavy: Float64Array.from(pts) })
  const above = [placed(makePart([poly([100, 500, 900, 500, 900, 600, 100, 600])]), [100, 500, 900, 600], [100, 500, 900, 600], 0, 'above')]
  // A body whose top bar spans 65% of its box (as 月's flaring left leg narrows its top share).
  const body = [{ ...placed(makePart([poly([100, 0, 380, 480, 900, 480, 900, 0])]), [100, 0, 900, 480], [100, 0, 900, 480], 0, 'body'), gap: -120 }]
  expect(composer.closed(body, above, 0.45)).toBe(false)
  expect(body[0].target[3]).toBe(480)
  // A peaked foot whose top spans 20% of its box still closes up to meet the bar above it.
  const peak = [{ ...placed(makePart([poly([100, 0, 420, 480, 580, 480, 900, 0])]), [100, 0, 900, 480], [100, 0, 900, 480], 0, 'peak'), gap: -120 }]
  expect(composer.closed(peak, above, 0.45)).toBe(true)
  expect(peak[0].target[3]).toBeGreaterThan(500)
  // An exact-touch or slightly overlapping peaked foot (as 一–𧘇 in Serif ⿱艹⿱一𧘇) still closes.
  const touch = [{ ...placed(makePart([poly([100, 0, 420, 500, 580, 500, 900, 0])]), [100, 0, 900, 500], [100, 0, 900, 500], 0, 'touch'), gap: -120 }]
  expect(composer.closed(touch, above, 0.45)).toBe(true)
  expect(touch[0].target[3]).toBeGreaterThan(500)
  const slight = [{ ...placed(makePart([poly([100, 0, 420, 510, 580, 510, 900, 0])]), [100, 0, 900, 510], [100, 0, 900, 510], 0, 'slight'), gap: -120 }]
  expect(composer.closed(slight, above, 0.45)).toBe(true)
  expect(slight[0].target[3]).toBeGreaterThan(510)
  // A peaked foot already overlapping by virtually all of reach is left to space() so clearance runs.
  const overlapping = [{ ...placed(makePart([poly([100, 0, 420, 520, 580, 520, 900, 0])]), [100, 0, 900, 520], [100, 0, 900, 520], 0, 'overlap'), gap: -20 }]
  expect(composer.closed(overlapping, above, 1)).toBe(false)
  expect(overlapping[0].target[3]).toBe(520)
  const aboveCopy = [placed(makePart([poly([100, 500, 900, 500, 900, 800, 100, 800])]), [100, 500, 900, 800], [100, 500, 900, 800], 0, 'above')]
  composer.space(1, [aboveCopy, overlapping], false)
  expect(overlapping[0].target[3]).toBeLessThan(520)
  expect(aboveCopy[0].target[1]).toBeGreaterThan(500)
})

test('closed raises a part no further than the ink allows where no level bar joins it', () => {
  const poly = pts => ({ ops: commands('M' + 'L'.repeat(pts.length / 2 - 1)), light: Float64Array.from(pts), heavy: Float64Array.from(pts) })
  const peak = top => [{ ...placed(makePart([poly([100, 0, 420, top, 580, top, 900, 0])]), [100, 0, 900, top], [100, 0, 900, top], 0, 'peak'), gap: -120 }]
  const over = (...pts) => [placed(makePart([poly(pts)]), [100, 500, 900, 800], [100, 500, 900, 800], 0, 'above')]
  // A block has no hollow: the part stops under it, and one that already stands in it is left to `space`.
  const block = over(100, 500, 900, 500, 900, 800, 100, 800)
  const low = peak(440)
  expect(composer.closed(low, block)).toBe(true)
  expect(low[0].target[3]).toBeGreaterThan(440)
  expect(low[0].target[3]).toBeLessThan(505)
  const inside = peak(520)
  expect(composer.closed(inside, block)).toBe(false)
  expect(inside[0].target[3]).toBe(520)
  // Under a roof with room for it the part rises by all of the donor's overlap.
  const roofed = peak(440)
  expect(composer.closed(roofed, over(100, 500, 160, 500, 160, 740, 840, 740, 840, 500, 900, 500, 900, 800, 100, 800))).toBe(true)
  expect(roofed[0].target[3]).toBeCloseTo(620, 0)
})

test('closed lets no part into a short slanted stroke', () => {
  const poly = pts => ({ ops: commands('M' + 'L'.repeat(pts.length / 2 - 1)), light: Float64Array.from(pts), heavy: Float64Array.from(pts) })
  const above = [placed(makePart([poly([100, 500, 180, 500, 180, 800, 100, 800]), poly([300, 500, 800, 700, 800, 750, 300, 550])]), [100, 500, 800, 800], [100, 500, 800, 800], 0, 'above')]
  const below = top => [{ ...placed(makePart([poly([350, 280, 510, top, 590, top, 750, 280])]), [350, 280, 750, top], [350, 280, 750, top], 0, 'peak'), gap: -200 }]
  const low = below(560)
  if (composer.closed(low, above)) expect(inkOverlap(above, low)).toBe(0)
  const inside = below(610)
  expect(composer.closed(inside, above)).toBe(false)
  expect(inside[0].target[3]).toBe(610)
})

test('shares keeps a character’s own piece proportions when every operand comes from that character', () => {
  const host = {
    '雨\tT': [{ h: '雲', op: '⿱', ok: ['云'], d: 0, si: 100, v: 1, j: 1, wh: 1, b: [100, 600, 900, 900], fr: [100, 100, 900, 900], k: [0] }],
    '云\tB': [{ h: '雲', op: '⿱', ok: ['雨'], d: 0, si: 900, v: 1, j: 1, wh: 1, b: [100, 100, 900, 560], fr: [100, 100, 900, 900], k: [1] }],
  }
  const recs = {
    雨: { ...character('雨', [[100, 600, 900, 900]]), ink: 900 },
    云: { ...character('云', [[100, 100, 900, 560]]), ink: 100 },
    雲: { ...character('雲', [[100, 600, 900, 900], [100, 100, 900, 560]]), s: '⿱雨云' },
    '⿱雨云': { e: '雲' },
  }
  const c = new Composer({ manifest: { constants, spelled: [] }, layout: null,
    rec: key => recs[key] ?? null, hosts: (w, p) => host[`${w}\t${p}`] ?? [], places: () => [] })
  // Rain has 9x the ink of cloud, yet 雲 draws cloud taller (460 vs 300). Mapping into a 400-tall
  // region keeps cloud taller than rain instead of inverting them by ink share.
  const [rain, cloud] = c.shares('⿱', ['雨', '云'], [100, 0, 900, 400], false)
  expect(cloud.target[3] - cloud.target[1]).toBeGreaterThan(rain.target[3] - rain.target[1])
  // Unrelated sequences that happen to borrow from another host keep ink-share allocation.
  const other = { ...recs, '⿱雨云': { e: '零' } }
  const c2 = new Composer({ manifest: { constants, spelled: [] }, layout: null,
    rec: key => other[key] ?? null, hosts: (w, p) => host[`${w}\t${p}`] ?? [], places: () => [] })
  const [rain2, cloud2] = c2.shares('⿱', ['雨', '云'], [100, 0, 900, 400], false)
  expect(rain2.target[3] - rain2.target[1]).toBeGreaterThan(cloud2.target[3] - cloud2.target[1])
})

test('alternatives keeps a spelled-out sequence key ahead of its contracted character', () => {
  expect(composer.alternatives(['⿰', '口', '南'], 'B')).toEqual(['⿰口南', '喃'])
  expect(composer.alternatives('喃', 'B')).toEqual(['喃'])
})
