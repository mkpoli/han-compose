import { describe, expect, it } from 'bun:test'
import { makePart, square, count } from '../src/geometry.js'
import { Composer } from '../src/compose.js'
import constants from '../src/constants.json' with { type: 'json' }
import {
  aspectKey,
  aspectOf,
  defects,
  Drawing,
  framed,
  agrees,
  GLYPH_LIMIT,
  keyedAspect,
  kept,
  LIMIT,
  pairWidth
} from '../src/stroke-check.js'

// A piece that lost a stroke, or took one, told from one drawn whole on a stroke's own scale
// (`tests/test_stroke_check.py`).
const W = 60
const rect = (x0, y0, x1, y1) => {
  const light = Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1])
  return {
    ops: [
      ['M', 1],
      ['L', 1],
      ['L', 1],
      ['L', 1]
    ],
    light,
    heavy: light.slice(),
    width: null
  }
}
/** A 貝-like frame with two inner bars, between y0 and y1, its strokes W thick. */
const shell = (y0 = 300, y1 = 900, squeeze = 1) => {
  const top = y0 + (y1 - y0) * squeeze,
    h = top - y0
  return [
    rect(100, y0, 100 + W, top),
    rect(440, y0, 440 + W, top),
    rect(100, top - W, 500, top),
    rect(100, y0, 500, y0 + W),
    ...[1 / 3, 2 / 3].map((f) => rect(100 + W, y0 + h * f, 440, y0 + h * f + W))
  ]
}
const feet = (y0 = 300) => [rect(150, y0 - 150, 230, y0 - 20), rect(370, y0 - 150, 450, y0 - 20)]
const drawing = (part, key) => new Drawing(framed(part, keyedAspect(key)))
const measured = (piece, reference) => {
  const key = aspectKey(aspectOf(piece))
  return defects(drawing(piece, key), drawing(reference, key))
}
const rule = { few: 4, agree: 2, share: 1 / 3 }

describe('the stroke check', () => {
  const whole = makePart([...shell(), ...feet()])
  it('finds nothing between a piece and itself', () => {
    expect(measured(whole, whole)).toEqual([0, 0])
  })
  it('finds a lost foot though it is little of the ink', () => {
    const footless = makePart([...shell(), ...feet().slice(1)])
    expect(1 - count(square(footless, 96)) / count(square(whole, 96))).toBeLessThan(0.1)
    const [missing, extra] = measured(footless, whole)
    expect(missing).toBeGreaterThan(LIMIT)
    expect(extra).toBeLessThanOrEqual(LIMIT)
  })
  it('finds a dot taken from the neighbour', () => {
    const [missing, extra] = measured(makePart([...shell(), ...feet(), rect(260, 160, 330, 240)]), whole)
    expect(extra).toBeGreaterThan(LIMIT)
    expect(missing).toBeLessThanOrEqual(LIMIT)
  })
  it('keeps the strokes of a part squeezed into half its height', () => {
    const squeezed = makePart([...shell(300, 900, 0.5), rect(150, 230, 230, 290), rect(370, 230, 450, 290)])
    const [missing, extra] = measured(squeezed, whole)
    expect(missing).toBeLessThanOrEqual(LIMIT)
    expect(extra).toBeLessThanOrEqual(LIMIT)
  })
  it('lets enough other cuts vouch for a form unlike the glyph', () => {
    const form = makePart(shell()),
      others = [0, 1, 2, 3].map(() => makePart(shell()))
    expect(kept(form, whole, others, drawing, aspectOf(form), rule)).toBe(true)
    expect(kept(form, whole, others.slice(0, 1), drawing, aspectOf(form), rule)).toBe(true)
    expect(kept(form, whole, [], drawing, aspectOf(form), rule)).toBe(false)
    expect(kept(form, null, [], drawing, aspectOf(form), rule)).toBe(true)
    const footless = makePart([...shell(), ...feet().slice(1)])
    expect(kept(footless, whole, [whole, whole], drawing, aspectOf(footless), rule)).toBe(false)
    // Fewer than `few` broken cuts that dropped more than half of `own`'s contours cannot vouch for each other.
    const half = makePart(shell().slice(0, 3))
    expect(kept(half, whole, [half, half], drawing, aspectOf(half), rule)).toBe(false)
  })
  it('lets a lone cut run a stroke further than the glyph, and holds one with company to its fellows', () => {
    const short = makePart([...shell().slice(0, 5), rect(160, 700, 260, 760), ...feet()])
    const [, extra] = measured(whole, short)
    expect(extra).toBeGreaterThan(LIMIT)
    expect(extra).toBeLessThanOrEqual(GLYPH_LIMIT)
    expect(kept(whole, short, [], drawing, aspectOf(whole), rule)).toBe(true)
    expect(kept(whole, short, [short, short, short, short], drawing, aspectOf(whole), rule)).toBe(false)
  })
  it('measures a bolder piece at the narrower stroke', () => {
    const whole = makePart([...shell(), ...feet()]),
      short = makePart([...shell().slice(0, 5), rect(160, 700, 260, 760), ...feet()])
    const key = aspectKey(aspectOf(whole))
    const bold = new Drawing(framed(whole, keyedAspect(key)), 40),
      fine = new Drawing(framed(short, keyedAspect(key)), 4)
    expect(pairWidth(bold, fine)).toBe(4)
    expect(defects(bold, fine)[1]).toBeGreaterThan(GLYPH_LIMIT)
    expect(agrees(bold, fine, GLYPH_LIMIT)).toBe(false)
  })
})

describe('a composer ranking cuts of 貝', () => {
  const composer = new Composer(
    {
      manifest: { constants, spelled: [], style: 'sans' },
      layout: null,
      rec: () => null,
      places: () => [],
      hosts: () => []
    },
    { fontStyle: 'sans' }
  )
  const whole = makePart([...shell(), ...feet()])
  const footless = makePart([...shell(), ...feet().slice(1)])
  composer.glyph = () => whole
  composer.own = (ch) => ch === '貝'
  const row = (h, piece) => [0, { record: { h }, piece }]
  const 甲 = row('甲', footless)
  it('leaves out the cut that gave a foot to its neighbour', () => {
    const kept = composer.strokesKept([甲, ...['乙', '丙', '丁', '戊'].map((h) => row(h, whole))], '貝', 'B')
    expect(kept.map((r) => r[1].record.h)).toEqual(['乙', '丙', '丁', '戊'])
  })
  it('weighs a cut again beside another cut of the same host', () => {
    const hosts = ['乙', '丙', '丁', '戊']
    const first = composer.strokesKept([甲, ...hosts.map((h) => row(h, whole))], '貝', 'B')
    const again = composer.strokesKept([甲, ...hosts.map((h) => row(h, footless))], '貝', 'B')
    expect(first.map((r) => r[1].record.h)).toEqual(hosts)
    expect(again.map((r) => r[1].record.h)).toEqual(['甲', ...hosts])
  })
  it('weighs a cut again beside other cuts', () => {
    const kept = composer.strokesKept(
      [甲, ...['己', '庚', '辛', '壬'].map((h) => row(h, footless))],
      '貝',
      'B'
    )
    expect(kept.map((r) => r[1].record.h)).toEqual(['甲', '己', '庚', '辛', '壬'])
  })
})
