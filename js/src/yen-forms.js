// 円 is 冂 around a stem and one bar. Faces that draw 青 with 月 supply no 円 at its foot, and a face
// without its own 円 takes the one its 靑 stands on.
import { fill, pointsBox, rings } from './geometry.js'

/** @typedef {{light: ArrayLike<number>, heavy: ArrayLike<number>, ops: any[]}} Contour */
/** @typedef {{contours: Contour[], box: number[]}} Glyph */

const RASTER = 96
/** The columns read for bars, clear of the legs, and the share of the height above the hook. */
const COLUMNS = [0.28, 0.72]
const ABOVE_HOOK = 0.72
/** The share of those columns a brushed corner may cross once more; the second bar of 月 fills most. */
const STRAY = 0.15
/** How far left of its shoulder the left leg may end, as a share of the width: 月 sweeps out further. */
const SWEEP = 0.1
/** How far down the frame the middle of the bar stands. */
const BAR = 0.49
/** How far a cell may press the opened-out 円 before the foot of 靑 is cut for it instead. */
export const YEN_STRETCH = 1.35
/** The faces whose 亠 leads with a dot (丶㇐); the others stand a stem on the bar (丨㇐). */
const DOTTED_LID = new Set(['fangsong', 'regular'])
const DOT_BAR = ['⿱', '丶', '㇐']

/**
 * Whether a cut is a 円: one bar under the roof, where 月 has two, and a left leg that stands.
 * @param {Glyph} glyph
 * @param {number[]} region
 */
export function drawsYen(glyph, region) {
  if (!glyph?.contours?.length || !(region[2] > region[0] && region[3] > region[1])) return false
  const mask = fill(rings(glyph.contours, glyph.contours.map(c => c.light), 6), RASTER, region)
  const rows = Math.trunc(ABOVE_HOOK * RASTER)
  const from = Math.trunc(COLUMNS[0] * RASTER), to = Math.trunc(COLUMNS[1] * RASTER)
  let two = 0, more = 0
  for (let col = from; col < to; col++) {
    let strokes = 0
    for (let row = 0, inside = 0; row < rows; row++) {
      const ink = mask[row * RASTER + col]
      if (ink && !inside) strokes++
      inside = ink
    }
    if (strokes === 2) two++
    else if (strokes > 2) more++
  }
  if (!two || more > STRAY * (to - from)) return false
  const leftmost = (/** @type {number} */ row) => mask.subarray(row * RASTER, (row + 1) * RASTER).indexOf(1)
  const shoulder = leftmost(Math.trunc(0.35 * RASTER))
  let foot = RASTER
  for (let row = Math.trunc(0.75 * RASTER); row < RASTER; row++) {
    const left = leftmost(row)
    if (left >= 0) foot = Math.min(foot, left)
  }
  return shoulder >= 0 && foot < RASTER && shoulder - foot <= SWEEP * RASTER
}

/**
 * The contours of 円 at the foot of a 靑 whose frame closes over two counters, opened out to `frame`.
 * The strokes, the corners and the hook keep their size; only the lengths between them grow.
 * Null where the glyph is not drawn so.
 * @param {Glyph | null | undefined} glyph
 * @param {number[]} frame
 * @returns {Contour[] | null}
 */
export function yenFromQing(glyph, frame) {
  if (!glyph?.contours?.length) return null
  const boxes = glyph.contours.map(c => pointsBox(c.light))
  const outer = boxes.reduce((best, b, i) => b[1] < boxes[best][1] ? i : best, 0)
  const [x0, y0, x1, y1] = boxes[outer]
  const held = boxes.map((_, i) => i)
    .filter(i => i !== outer && boxes[i][0] > x0 && boxes[i][2] < x1 && boxes[i][1] > y0 && boxes[i][3] < y1)
    .sort((a, b) => boxes[a][0] - boxes[b][0])
  if (held.length !== 2) return null
  const [left, right] = held.map(i => boxes[i])
  if (left[2] >= right[0] || y1 < Math.max(left[3], right[3])) return null
  const floor = Math.min(left[1], right[1]), leg = left[0] - x0
  // Below the bar the outline runs across the lower room, then down to the hook.
  const points = glyph.contours[outer].light
  const inner = []
  for (let i = 0; i < points.length; i += 2) {
    if (points[i] > left[0] - 1 && points[i] < right[2] + 1 && points[i + 1] < floor) inner.push(points[i + 1])
  }
  if (inner.length < 2) return null
  const under = Math.max(...inner)
  const below = inner.filter(y => y < under - (floor - under))
  if (!below.length) return null
  const hook = Math.max(...below)
  const spansX = [[left[0] + leg, left[2]], [right[0], right[2] - leg]]
  const upper = [floor, Math.max(left[3], right[3]) - leg], lower = [hook, under]
  const growX = (frame[2] - frame[0]) - (x1 - x0), growY = (frame[3] - frame[1]) - (y1 - y0)
  const width = spansX.reduce((sum, [a, b]) => sum + b - a, 0)
  const bar = frame[3] - BAR * (frame[3] - frame[1])
  const growUpper = (frame[3] - bar) - (y1 - (floor + under) / 2), growLower = growY - growUpper
  if (!(width > 0 && upper[1] > upper[0] && lower[1] > lower[0] && growX >= 0 && growUpper >= 0 && growLower >= 0)) return null
  const share = (/** @type {number} */ v, /** @type {number[]} */ [a, b]) => Math.max(0, Math.min(1, (v - a) / (b - a)))
  const shift = (/** @type {number} */ x, /** @type {number} */ y) => {
    // The hook stays whole under the right leg.
    const along = y < under - 1 && x > left[2] - leg ? growX
      : spansX.reduce((sum, span) => sum + share(x, span) * (span[1] - span[0]) / width * growX, 0)
    return [frame[0] - x0 + along, frame[1] - y0 + share(y, lower) * growLower + share(y, upper) * growUpper]
  }
  return [outer, ...held].map(i => {
    const contour = glyph.contours[i]
    const light = Float64Array.from(contour.light), heavy = Float64Array.from(contour.heavy)
    for (let k = 0; k < light.length; k += 2) {
      const [dx, dy] = shift(contour.light[k], contour.light[k + 1])
      light[k] += dx; heavy[k] += dx
      light[k + 1] += dy; heavy[k + 1] += dy
    }
    return { ...contour, light, heavy }
  })
}

/**
 * What a lid under 冂 or 𰀃 draws: ⿵冂亠 is 円 where the face writes 亠 as 丨㇐, and holds 丶㇐
 * where it writes the dot; ⿵𰀃亠 is either one under 一. Null for any other description.
 * @param {any} node
 * @param {string} style
 * @returns {any}
 */
export function jiongLid(node, style) {
  if (!Array.isArray(node) || node.length !== 3 || node[0] !== '⿵' || (node[1] !== '冂' && node[1] !== '𰀃')) return null
  const child = node[2]
  const dotBar = Array.isArray(child) && child.length === 3 && child[0] === '⿱' && child[1] === '丶'
    && (child[2] === '㇐' || child[2] === '一')
  const dotted = child === '亠' && DOTTED_LID.has(style)
  if (child !== '亠' && child !== '丄' && !dotBar) return null
  const foot = dotted ? ['⿵', '冂', DOT_BAR] : dotBar ? ['⿵', '冂', child] : '円'
  if (node[1] === '𰀃') return ['⿱', '一', foot]
  return dotBar ? null : foot
}

/** The characters a description holding 円 or a lid under 冂 is drawn from, for the loader to fetch first.
 * @param {any} node @param {string} style @returns {string[]} */
export function yenSources(node, style) {
  const lid = jiongLid(node, style)
  const drawn = lid ?? node
  const own = drawn === '円' || (Array.isArray(drawn) && drawn[2] === '円')
  return [...(own ? ['円', '靑', '冂'] : []), ...(lid ? ['冂', '丶', '一'] : [])]
}
