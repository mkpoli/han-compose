import { describe, expect, test } from 'vitest'
import { Composer } from '../src/compose.js'

const boxPart = box => ({ box, contours: [] })

describe('hookless 匕 (⿺𠃊丿 / ⿺𠃊㇒)', () => {
  test('uses native FALLING_TOP stroke, caps wide-slot width at 1.85x height, and joins inner cleanly to outer stem', () => {
    const c = Object.create(Composer.prototype)
    const glyphs = {
      '𠃊': boxPart([100, 100, 880, 820]),
      '㇒': boxPart([180, 400, 860, 760]),
      '丿': boxPart([240, 120, 780, 850]),
    }
    const cutFall = boxPart([90, 690, 890, 830])
    c.excluded = () => false
    c.drawnGlyph = ch => glyphs[ch] ?? null
    c.cutStroke = key => (key === '㇒T' ? cutFall : null)
    c.ink = () => 10

    // Wide flat top slot (as atop 眞): caps width at 1.85 * h and centers horizontally
    const wide = c.hooklessBi(['𠃊', '㇒'], [0, 700, 1000, 950])
    expect(wide).not.toBeNull()
    expect(wide).toHaveLength(2)
    expect(wide[0].target[2] - wide[0].target[0]).toBeCloseTo(1.85 * 250, 5)
    expect(wide[0].target[0]).toBeGreaterThan(0)
    expect(wide[1].origin).toBe('stroke ㇒T')
    expect(wide[1].target[1]).toBeGreaterThan(wide[0].target[1] + 0.4 * 250)

    // Falls back to glyph ㇒ when cutStroke is absent
    c.cutStroke = () => null
    const fallback = c.hooklessBi(['𠃊', '丿'], [0, 0, 1000, 1000])
    expect(fallback).not.toBeNull()
    expect(fallback[1].origin).toBe('glyph ㇒')
    expect(fallback[0].target).toEqual([0, 0, 1000, 1000])
  })

  test('prefers native cutStroke donor for 𠃊 and respects excluded outer or inner strokes', () => {
    const c = Object.create(Composer.prototype)
    const nativeL = boxPart([215, 74, 884, 693])
    const fallbackL = boxPart([152, 1, 848, 712])
    const cutFall = boxPart([90, 690, 890, 830])
    c.excluded = () => false
    c.drawnGlyph = ch => (ch === '𠃊' ? fallbackL : null)
    c.cutStroke = key => (key === '𠃊' ? nativeL : key === '㇒T' ? cutFall : null)
    c.ink = () => 10
    const placed = c.hooklessBi(['𠃊', '㇒'], [0, 0, 1000, 1000])
    expect(placed?.[0].part).toBe(nativeL)

    c.excluded = ch => ch === '𠃊'
    expect(c.hooklessBi(['𠃊', '㇒'], [0, 0, 1000, 1000])).toBeNull()
    c.excluded = ch => ch === '丿'
    expect(c.hooklessBi(['𠃊', '丿'], [0, 0, 1000, 1000])).toBeNull()
  })
})
