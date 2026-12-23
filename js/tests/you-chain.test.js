import { expect, test } from 'bun:test'
import faces from './fixtures/you-variants.json' with { type: 'json' }
import fangsong from './fixtures/fangsong-stroke-donor.json' with { type: 'json' }
import { EM_BOX, iou, partOf, placed, raster } from '../src/geometry.js'
import { drawingChain } from '../src/chain-corrections.js'
import { youChainDonors, youChainParts, youHookPiece } from '../src/you-chain.js'

const korean = '#(-㇝x1㇇)', earlier = '#(㇝㇇^,0x1)'
const face = (style, exclude = []) => ({
  fontStyle: style, C: { face: EM_BOX }, excluded: key => exclude.includes(key),
  glyphRecord: char => faces[style][char] ?? (style === 'fangsong' ? fangsong[char] : null),
})

// Native outlines from the pinned Sans, Serif, FangSong, Kai and Pen exports.
// Compare in their original em against the body's contour and the added 提.
test('the Korean raised entry joins the top bar of each native 又', () => {
  expect(drawingChain(earlier)).toBe(korean)
  for (const style of Object.keys(faces)) {
    const composer = face(style)
    const [body, entry] = youChainParts(composer, korean, EM_BOX, true)
    const native = partOf(faces[style].又)
    const old = raster([placed(native, native.box, native.box, 0, '')], 192)
    const current = raster([body], 192), rising = raster([entry], 192)
    expect(iou(old, current)).toBeGreaterThan(0.84)
    expect(rising.filter((ink, i) => ink && current[i]).length).toBeGreaterThan(7)
    expect(rising.filter((ink, i) => ink && !current[i]).length).toBeGreaterThan(25)
  }
})

test('uses the regional reference fallback when a calibrated donor is excluded or revised', () => {
  for (const char of ['又', '㇀', '㇇', '㇝', korean, '刁']) {
    expect(youChainParts(face('fangsong', [char]), korean, EM_BOX, true)).toBeNull()
  }
  expect(youChainParts({ ...face('regular'), glyphRecord: char => faces.sans[char] }, korean, EM_BOX, true)).toBeNull()
  expect(youChainDonors('#(-乀x1㇇)', 'sans')).toEqual([])
  expect(youChainDonors(korean, 'fangsong')).toContain('刁')
})

test('compensates rising-entry reach in narrow right-hand compounds', () => {
  const narrow = { ...face('sans'), C: { face: EM_BOX, STRETCH: 1.6 } }
  const [soloBody, soloEntry] = youChainParts(narrow, korean, EM_BOX, true)
  const [bodyPart, rightEntry] = youChainParts(narrow, korean, [380, -80, 960, 760], false)
  const soloReach = (soloEntry.target[2] - soloEntry.target[0]) / (soloBody.target[2] - soloBody.target[0])
  const rightReach = (rightEntry.target[2] - rightEntry.target[0]) / (bodyPart.target[2] - bodyPart.target[0])
  expect(rightReach).toBeGreaterThan(soloReach)
})

const contour = pts => {
  const light = new Float64Array(pts.flat())
  return { ops: pts.map((_, i) => [i ? 'L' : 'M', 1, false]), light, heavy: light.slice() }
}
const signedArea = pts => {
  let sum = 0
  for (let i = 0; i < pts.length; i += 2) {
    const j = (i + 2) % pts.length
    sum += pts[i] * pts[j + 1] - pts[j] * pts[i + 1]
  }
  return sum
}
const bounds = c => {
  const xs = [...c.light].filter((_, i) => i % 2 === 0), ys = [...c.light].filter((_, i) => i % 2)
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
/** 又 as a bar, a 丿 and a 乀 whose head stands at `top`. */
const youCut = top => ({
  contours: [
    contour([[60, 750], [410, 750], [410, 680], [60, 680]]),
    contour([[370, 750], [430, 750], [110, 40], [50, 40]]),
    contour([[110, top], [170, top], [430, 80], [370, 80]]),
  ],
  box: [50, 40, 430, 750],
})

test('the entry of a left-hand cut starts at the head of its short 丶, which keeps its place', () => {
  const piece = youCut(560), hooked = youHookPiece(face('sans'), piece)
  expect(hooked.contours.length).toBe(4)
  expect([...hooked.contours[2].light]).toEqual([...piece.contours[2].light])
  const [left, , , top] = bounds(hooked.contours[3])
  expect(left).toBeLessThan(110)
  expect(top).toBeGreaterThan(530)
  expect(top).toBeLessThan(600)
})

test('the entry of a cut whose stroke meets the bar joins the bar and ends close to its left end', () => {
  const hooked = youHookPiece(face('sans'), youCut(690)), [left, , , top] = bounds(hooked.contours[3])
  expect(top).toBeGreaterThan(690)
  expect(top).toBeLessThan(750)
  expect(left).toBeGreaterThan(60 - 0.12 * 380)
})

test('a cut whose stroke stops short of its bar leaves the drawing to the calibrated glyph', () => {
  expect(youHookPiece(face('sans'), youCut(645))).toBeNull()
})

test('added contours run the way of the body in every face, whichever way the cut is wound', () => {
  for (const style of Object.keys(faces)) for (const turn of [false, true]) {
    const piece = youCut(690)
    if (turn) piece.contours = piece.contours.map(c => contour(Array.from({ length: 4 }, (_, i) => [...c.light.slice(6 - 2 * i, 8 - 2 * i)])))
    const { contours } = youHookPiece(face(style), piece)
    expect(new Set(contours.map(c => Math.sign(signedArea(c.light)))).size).toBe(1)
  }
})

test('a cut its face already draws with the entry gains no second one', () => {
  const piece = youCut(690)
  // An entry that reaches 乀 below the bar, hanging free for a few rows only.
  piece.contours.push(contour([[60, 590], [150, 640], [150, 615], [75, 565]]))
  expect(youHookPiece(face('serif'), piece)).toBe(piece)
})

test('the head of a stroke too close to the bar end moves in to leave the entry room, its foot staying', () => {
  const piece = youCut(690)
  piece.contours[2] = contour([[75, 690], [135, 690], [430, 80], [370, 80]])
  const hooked = youHookPiece(face('sans'), piece)
  const [before, after] = [piece, hooked].map(p => [...p.contours[2].light])
  expect(after[0]).toBeGreaterThan(before[0])
  expect(after[2] - after[0]).toBeCloseTo(before[2] - before[0], 5)
  expect(after.slice(4)).toEqual(before.slice(4))
  expect([...hooked.contours[0].light]).toEqual([...piece.contours[0].light])
})
