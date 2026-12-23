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

test('youHookPiece joins hook directly to detached left-hand 丶 cap without lifting it into the top bar and aligns winding', () => {
  const mkContour = (pts) => {
    const arr = new Float64Array(pts.flat())
    return { light: arr, heavy: arr.slice(), tags: new Uint8Array(pts.length).fill(1) }
  }
  // Left-position 又 cut with a natural gap between top bar (y=680..750) and 丶 (y=80..560).
  const bar = mkContour([[60, 750], [410, 750], [410, 680], [60, 680]])
  const sweep = mkContour([[370, 750], [420, 750], [110, 40], [50, 40]])
  const desc = mkContour([[110, 560], [170, 560], [430, 80], [370, 80]])
  const piece = { contours: [bar, sweep, desc], box: [50, 40, 430, 750] }
  const hooked = youHookPiece(face('sans'), piece)
  expect(hooked).not.toBeNull()
  // Descending contour (index 2) keeps its native top cap at y=560 (not stretched to the top bar).
  const kept = hooked.contours[2].light
  let maxDescY = -Infinity
  for (let i = 1; i < kept.length; i += 2) maxDescY = Math.max(maxDescY, kept[i])
  expect(maxDescY).toBe(560)
  // Hook contour (index 3) joins near the 丶 cap (around y=560), not up at the top bar (y=715).
  const hookPts = hooked.contours[3].light
  let maxHookY = -Infinity
  for (let i = 1; i < hookPts.length; i += 2) maxHookY = Math.max(maxHookY, hookPts[i])
  expect(maxHookY).toBeGreaterThan(500)
  expect(maxHookY).toBeLessThan(610)
  // Hook contour shares the same winding sign as the body contour.
  const signedArea = pts => {
    let s = 0
    for (let i = 0; i < pts.length; i += 2) {
      const j = (i + 2) % pts.length
      s += pts[i] * pts[j + 1] - pts[j] * pts[i + 1]
    }
    return s
  }
  expect(Math.sign(signedArea(hookPts))).toBe(Math.sign(signedArea(hooked.contours[0].light)))
})
