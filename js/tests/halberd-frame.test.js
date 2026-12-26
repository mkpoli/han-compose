import { describe, expect, test } from 'bun:test'
import { HALBERD_FRAMES, holdsInHalberd, isDense, openedAcross, roomFor, airedBox, insetBox } from '../src/halberd-frame.js'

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

  test('only a dense part takes the whole height', () => {
    const seat = [0, 0, 100, 200], square = () => [0, 0, 100, 100]
    const mouth = roomFor('口', seat, square)
    expect(mouth[3] - mouth[1]).toBeCloseTo(115)
    expect(mouth[1]).toBeLessThan(200 - mouth[3])
    const tall = roomFor('口', seat, () => [0, 0, 100, 140])
    expect((tall[3] - tall[1]) / (tall[2] - tall[0])).toBeCloseTo(1.25)
    expect(insetBox('口', [0, 0, 100, 200])).toEqual([5, 10, 95, 190])
    expect(insetBox('女', [0, 0, 100, 200])).toEqual([0, 0, 100, 200])
    expect(airedBox(['⿱', '一', '口'], seat, [0, 90, 100, 100], [0, 0, 100, 88])).toEqual([0, 0, 100, 78])
    expect(airedBox(['⿱', '一', '女'], seat, [0, 90, 100, 100], [0, 0, 100, 88])).toEqual([0, 0, 100, 88])
    const woman = roomFor('女', seat, square)
    expect(woman[3] - woman[1]).toBeCloseTo(140)
    expect(roomFor(['⿱', ['⿲', '糹', '言', '糹'], ['⿲', '長', '馬', '長']], seat, square)).toEqual(seat)
  })
})
