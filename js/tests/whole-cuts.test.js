import { describe, expect, it } from 'bun:test'
import { Composer } from '../src/compose.js'
import { makePart, pointsBox } from '../src/geometry.js'
import constants from '../src/constants.json' with { type: 'json' }

// A host of ⿱雨非 in font units, y up: the frame of 雨 and one dot, a second dot and a wide bar within
// the frame, and the body of 非 below. The export gave the second dot and the bar to 非.
const BOXES = [[100, 500, 900, 900], [250, 700, 400, 760], [600, 700, 750, 760], [150, 560, 850, 620], [100, 0, 900, 450]]
const glyph = () => makePart(BOXES.map(([x0, y0, x1, y1]) => {
  const light = Float64Array.from([x0, y0, x1, y0, x1, y1, x0, y1])
  return { ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light, heavy: light.slice(), width: null }
}))
const entry = (i, ok, k, b, h = '霏') => ({ h, op: '⿱', d: 0, i, j: 1, ok: [ok], k, b, r: 0, v: 1 })
const lists = {
  // 雲 holds 雨 whole, in three outlines.
  'T\t雨': [entry(0, '非', [0, 1], [100, 500, 900, 900]), entry(0, '云', [0, 1, 2], [100, 500, 900, 900], '雲'),
    // 𩅌 has three parts, and its middle one would keep the dot.
    { ...entry(0, '尚', [0, 1], [100, 500, 900, 900], '𩅌'), op: '⿳', ok: ['尚', '大'] }],
  'B\t非': [entry(1, '雨', [2, 3, 4], [100, 0, 900, 760])],
  'T\t雪': [entry(0, '非', [0, 1], [100, 500, 900, 900])],
  'B\t隹': [entry(1, '雪', [2, 3, 4], [100, 0, 900, 760])],
  'B\t云': [entry(1, '雨', [3, 4], [100, 0, 900, 620], '雲')],
}
const pieceOf = (part, place, at = 0) => {
  const composer = new Composer({
    manifest: { constants, spelled: [], style: 'fangsong' }, layout: null, rec: () => null, places: () => [],
    hosts: (key, at) => lists[`${at}\t${key}`] ?? [],
  }, { fontStyle: 'fangsong' })
  composer.glyph = glyph
  return composer.pieceOf(composer.hostsOf(part, place)[at])
}
const boxes = piece => piece.contours.map(contour => Array.from(pointsBox(contour.light)))

describe('a dot of 雨 that the host cut gives to the part below', () => {
  it('returns to 雨, and a larger outline stays where the cut put it', () => {
    const piece = pieceOf('雨', 'T')
    expect(boxes(piece)).toEqual([BOXES[0], BOXES[1], BOXES[2]])
    expect(piece.box).toEqual([100, 500, 900, 900])
  })
  it('leaves the part below, which keeps its place', () => {
    const piece = pieceOf('非', 'B')
    expect(boxes(piece)).toEqual([BOXES[3], BOXES[4]])
    expect(piece.box).toEqual([100, 0, 900, 760])
  })
  it('is not looked for in a cut as full as any', () => {
    expect(boxes(pieceOf('雨', 'T', 1))).toEqual([BOXES[0], BOXES[1], BOXES[2]])
    expect(boxes(pieceOf('云', 'B'))).toEqual([BOXES[3], BOXES[4]])
  })
  it('is not taken in a host of three parts', () => {
    expect(boxes(pieceOf('雨', 'T', 2))).toEqual([BOXES[0], BOXES[1]])
  })
  it('stays in the cut beside a part that has no row of dots', () => {
    expect(boxes(pieceOf('雪', 'T'))).toEqual([BOXES[0], BOXES[1]])
    expect(boxes(pieceOf('隹', 'B'))).toEqual([BOXES[2], BOXES[3], BOXES[4]])
  })
})
