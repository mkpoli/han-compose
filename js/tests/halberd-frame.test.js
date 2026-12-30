import { describe, expect, test } from 'bun:test'
import { Composer } from '../src/compose.js'
import { partOf, placed, union } from '../src/geometry.js'
import { HALBERD_FRAMES, holdsInHalberd, isDense, isFlat, openedAcross, roomFor, airedBox, insetBox } from '../src/halberd-frame.js'
import { constants } from './fixtures/small-export.js'
// The frame of each face's donor and its 吴: Source Han Sans and Serif, Nôm Na Tống and the static faces.
import held from './fixtures/halberd-held.json' with { type: 'json' }

describe('戊 round another part', () => {
  test('a frame and a seat for every face', () => {
    expect(Object.keys(HALBERD_FRAMES)).toEqual(['sans', 'serif', 'woodblock', 'fangsong', 'regular', 'pen-writing'])
    for (const { seat: [x0, y0, x1, y1] } of Object.values(HALBERD_FRAMES)) expect((x1 - x0) * (y1 - y0)).toBeGreaterThan(0.22)
  })

  test('戌, 戍 and 成 keep their own strokes', () => {
    for (const part of ['一', '丶', '𠃌']) expect(holdsInHalberd(['⿵', '戊', part])).toBe(false)
    expect(holdsInHalberd(['⿵', '戊', '口'])).toBe(true)
    expect(holdsInHalberd(['⿵', '戊', ['⿱', '一', '口']])).toBe(true)
  })

  test('a dense part opens the frame, in order and within its width', () => {
    expect(isDense(['⿱', ['⿲', '糹', '言', '糹'], ['⿲', '長', '馬', '長']])).toBe(true)
    expect(isDense(['⿱', '口', '心'])).toBe(false)
    const across = openedAcross(0.63), at = Array.from({ length: 101 }, (_, i) => across(i / 100))
    expect(at[0]).toBe(0)
    expect(at[100]).toBe(1)
    for (let i = 1; i < at.length; i++) expect(at[i]).toBeGreaterThan(at[i - 1])
    expect(across(0.63)).toBeCloseTo(0.73)
  })

  test('a dense part takes the whole seat, a simple one stands halfway up the opening', () => {
    const seat = [0, 0, 100, 200], opening = [-20, 230], square = () => [0, 0, 100, 100]
    const room = (part, box = square) => roomFor(part, seat, opening, box), height = ([, foot, , head]) => head - foot
    expect(height(room('口'))).toBeCloseTo(115)
    expect(height(room('女'))).toBeCloseTo(140)
    expect(height(room('口', () => [0, 0, 100, 140]))).toBeCloseTo(125)
    expect(height(room('吴', () => [0, 0, 100, 300]))).toBeCloseTo(205)
    for (const part of ['口', '女', ['⿱', '一', '口']]) {
      const [, foot, , head] = room(part)
      expect(230 - head).toBeCloseTo(foot + 20)
    }
    expect(room(['⿱', ['⿲', '糹', '言', '糹'], ['⿲', '長', '馬', '長']])).toEqual(seat)
    expect(isFlat([0, 0, 100, 100], seat)).toBe(true)
    expect(isFlat([0, 0, 100, 150], seat)).toBe(false)
  })

  test('a box draws in from the strokes, and clear of the part over it', () => {
    const seat = [0, 0, 100, 200]
    expect(insetBox('口', [0, 0, 100, 200])).toEqual([5, 10, 95, 190])
    expect(insetBox('女', [0, 0, 100, 200])).toEqual([0, 0, 100, 200])
    expect(airedBox(['⿱', '一', '口'], seat, [0, 90, 100, 100], [0, 0, 100, 88])).toEqual([0, 0, 100, 78])
    expect(airedBox(['⿱', '一', '女'], seat, [0, 90, 100, 100], [0, 0, 100, 88])).toEqual([0, 0, 100, 88])
  })

  // The white over and under the part, as shares of the height from the foot of the frame to its bar.
  test.each(Object.keys(HALBERD_FRAMES))('吴 stands midway under the bar in %s', style => {
    const { char, bar } = HALBERD_FRAMES[style], { frame: record, wu, stem } = held[style]
    const composer = new Composer({ manifest: { constants }, layout: null, rec: () => null, hosts: () => [], places: () => [] }, { fontStyle: style })
    composer.stem0 = stem
    Object.assign(composer, { glyphRecord: ch => ch === char ? record : ch === '吴' ? wu : null, glyph: ch => ch === '吴' ? partOf(wu) : null,
      ink: () => 1, host: () => null, forced: () => false })
    const region = constants.face, node = ['⿵', '戊', '吴']
    const halberd = composer.halberdFrame(node, region)
    expect(halberd).not.toBeNull()
    const inner = [placed(partOf(wu), partOf(wu).box, halberd.room, 1, 'glyph 吴')]
    composer.fitHalberd(halberd, '吴', inner, region)
    const [, foot, , head] = halberd.frame.target, open = bar * (head - foot), [, low, , high] = union(inner.map(part => part.target))
    const over = (foot + open - high) / open, under = (low - foot) / open
    expect(over).toBeGreaterThan(0.05)
    expect(over).toBeLessThan(0.2)
    expect(Math.abs(over - under)).toBeLessThan(0.12)
  })
})
