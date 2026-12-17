// @ts-nocheck
import { derived, segments } from './geometry.js'

// Zhuque FangSong's 器 joins the upper-left and both lower mouths to 大 in
// one contour. Each pair names the endpoints of an arc between brush joins.
const fangQi = '59331fcf520a83f21489f3ace7ac7e000ac634f33faf4e98b3a1fd75b0378151'

// In Nom Na Tong's 器 the falling strokes meet the two lower mouths.
const woodblockQi = '890472ad192e96d7e96d1ed3d562443b49c773ee635715d1c03334413e8eab5a'

function cutArcs(contour, arcs) {
  function trace(points) {
    const source = segments(contour.ops, points)
    const result = []
    for (const [start, end] of arcs) {
      result.push([result.length ? 'L' : 'M', [source[start][1].at(-1)]])
      result.push(...source.slice(start + 1, end + 1))
    }
    return result
  }
  const light = trace(contour.light), heavy = trace(contour.heavy)
  const coordinates = path => Float64Array.from(path.flatMap(([, points]) => points.flat()))
  return { ...contour, ops: light.map(([op, points]) => [op, points.length, false]),
    light: coordinates(light), heavy: coordinates(heavy) }
}

export function brushQiRows(glyph, digest) {
  if (digest === woodblockQi) {
    const [leftHole, rightHole, upperLeftHole, upperRightHole, joined, upperLeft, dot, upperRight] = glyph.contours
    const lowerLeft = cutArcs(joined, [[32, 44]])
    const lowerRight = cutArcs(joined, [[51, 58], [0, 3]])
    return {
      upper: derived(glyph, [upperLeft, upperLeftHole, upperRight, upperRightHole]),
      body: derived(glyph, [cutArcs(joined, [[3, 32], [44, 51]])]),
      lower: derived(glyph, [lowerLeft, leftHole, lowerRight, rightHole]),
      dot: derived(glyph, [dot]),
    }
  }
  if (digest !== fangQi) return null
  const [joined, lowerLeftHole, lowerRightHole, upperLeftHole, dot, upperRight, upperRightHole] = glyph.contours
  const upperLeft = cutArcs(joined, [[0, 29], [132, 133]])
  const lowerRight = cutArcs(joined, [[61, 84]])
  const lowerLeft = cutArcs(joined, [[87, 112], [117, 120]])
  const body = cutArcs(joined, [[29, 61], [84, 87], [112, 117], [120, 132]])
  return {
    upper: derived(glyph, [upperLeft, upperLeftHole, upperRight, upperRightHole]),
    body: derived(glyph, [body]),
    lower: derived(glyph, [lowerLeft, lowerLeftHole, lowerRight, lowerRightHole]),
    dot: derived(glyph, [dot]),
  }
}

// X-00014 (CDP-8BC8) = ㇯㇯侯亻矢, data/custom-forms.tsv. In Zhuque
// FangSong and TW-Kai the long bar shares a contour with 矢.
export function houTop(glyph, digest) {
  const c = glyph.contours
  switch (digest) {
    case '31d89ad51170fe9ef66e6bc8e45f3bb4e897f73d995c81afb1f203695245e25f': // Sans
      return derived(glyph, [c[0], c[1]])
    case '8e20cdf4c542d8938f7b0d0e372e5836cad3bac23f8428f22620654cb6cb31c6': // Serif
      return derived(glyph, [c[5], c[6], c[1]])
    case '6132aec7c930a5deff9f8991af6f680aa1fb61f56168ea20a88ca5d09cd676c2': // Woodblock
      return derived(glyph, [c[2]])
    case 'c7d4e77bd11684135b69eaf0655deeda484b59a431ad837e6417c0cd764f9490': // FangSong
      return derived(glyph, [cutArcs(c[0], [[20, 59]])])
    case '5ba72585d30dfce0cd612e48e03ee52609b01860876de4578406e8a61bdf3200': // Regular
      return derived(glyph, [cutArcs(c[2], [[26, 90]])])
    case 'd58b10b4c7db9fd3ad4e7436efe4d9af93b68c369973b4398c7b5b2625afe1e5': // Pen
      return derived(glyph, [c[1]])
    default:
      return null
  }
}
