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
  hollow,
  HOLLOWS,
  keyedAspect,
  kept,
  LIMIT,
  pairWidth,
  refoldedDrawing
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

describe('a surround', () => {
  /** A 虍-like surround `head` high in a box 1000 high: a roof, a leg down its left, and a bar and a
   *  stem that hang from the roof, with `extra` strokes. */
  const strokes = (head) => [
    rect(100, 900 - W, 900, 900),
    rect(100, -100, 100 + W, 900),
    rect(300, 900 - head, 850, 900 - head + W),
    rect(500, 900 - head, 500 + W, 900)
  ]
  const cover = (head, ...extra) => makePart([...strokes(head), ...extra])
  const others = [350, 350, 350, 350, 350].map((head) => cover(head))
  const holds = (piece, place = '⿸0') =>
    kept(piece, null, others, drawing, aspectOf(piece), rule, HOLLOWS[place] ?? null, refoldedDrawing)

  it('agrees with its fellows when its head is lower or higher', () => {
    expect(holds(cover(500), '⿰0')).toBe(false)
    expect(holds(cover(500))).toBe(true)
    expect(holds(cover(270))).toBe(true)
  })
  it('is still left out when it lost a stroke or took one', () => {
    expect(holds(makePart(strokes(500).filter((_, i) => i !== 2)))).toBe(false)
    expect(holds(cover(500, rect(250, 0, 900, W)))).toBe(false)
  })
  it('is not taken for one with a flat head when it lost its dot', () => {
    const roof = rect(100, 740, 900, 800), leg = rect(100, -100, 160, 800), dot = rect(470, 800, 530, 890)
    const fellows = [1, 2, 3, 4, 5].map(() => makePart([roof, leg, dot]))
    const held = (piece) =>
      kept(piece, null, fellows, drawing, aspectOf(piece), rule, HOLLOWS['⿸0'], refoldedDrawing)
    expect(held(makePart([roof, leg, dot]))).toBe(true)
    expect(held(makePart([roof, leg]))).toBe(false)
  })
  it('leaves a hollow where it holds its part', () => {
    const [left, top, right, bottom] = hollow(drawing(cover(500), 0).mask, HOLLOWS['⿸0'])
    expect(Math.abs(left - W / 800)).toBeLessThan(0.03)
    expect(Math.abs(top - 0.5)).toBeLessThan(0.03)
    expect([right, bottom]).toEqual([1, 1])
    expect(hollow(new Uint8Array(4096).fill(1), [2, 2])).toBeNull()
    expect(hollow(new Uint8Array(4096), [2, 2])).toBeNull()
    // A wide thin bottom strip must not shadow a valid >= HOLLOW x HOLLOW opening above it.
    const m = new Uint8Array(4096)
    for (let r = 0; r < 16; r++) for (let c = 0; c < 64; c++) m[r * 64 + c] = 1
    for (let r = 16; r < 56; r++) for (let c = 0; c < 54; c++) m[r * 64 + c] = 1
    for (let r = 56; r < 64; r++) m[r * 64] = 1
    expect(hollow(m, [2, 2])).toEqual([54 / 64, 16 / 64, 1, 1])
  })
  it('splits diagonal edges at fold knots so collinear vertices refold identically', () => {
    const poly = pts => ({ ops: [['M', 1], ...Array(pts.length / 2 - 1).fill(['L', 1])], light: Float64Array.from(pts), heavy: Float64Array.from(pts) })
    const diagA = poly([100, 100, 200, 100, 900, 900, 800, 900])
    const diagB = poly([100, 100, 200, 100, 550, 500, 900, 900, 800, 900, 450, 500])
    const moves = [[[0, 0.4, 1], [0, 0.55, 1]], [[0, 0.4, 1], [0, 0.55, 1]]]
    const a = refoldedDrawing(makePart([diagA]), 0, moves).mask
    const b = refoldedDrawing(makePart([diagB]), 0, moves).mask
    expect(Array.from(a)).toEqual(Array.from(b))
  })
})
