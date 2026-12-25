// 円 is 冂 around a stem and one bar. Faces that draw 青 with 月 supply no 円 at its foot, and a face
// without its own 円 takes the one its 靑 stands on.
import { drawnContours, fill, makePart, pointsBox, rings, scaleOf, union } from './geometry.js'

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
/** The thickness, in units of the em, no bar is thinned past. */
const HAIRLINE = 30
/** The least and the most of a glyph's height its 円 or 月 foot takes. */
const FOOT = [0.2, 0.65]
/** How far down the frame the middle of the bar stands. */
const BAR = 0.49
/** How far a cell may press the opened-out 円 before the foot of 靑 is cut for it instead. */
export const YEN_STRETCH = 1.35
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
  if (!(spansX.every(([a, b]) => b > a) && upper[1] > upper[0] && lower[1] > lower[0] && growX >= 0 && growUpper >= 0 && growLower >= 0)) return null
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

/** Whether a node's operator carries a modifier, which says how its parts are drawn. @param {any} node */
const noted = node => Boolean(node.note)

/**
 * What a lid under 冂 or 𰀃 draws, in every face: ⿵冂丄 is 円 and ⿵冂亠 holds a dot over a bar;
 * under 𰀃 each stands below 一. Null for any other description.
 * @param {any} node
 * @returns {any}
 */
export function jiongLid(node) {
  if (!Array.isArray(node) || noted(node) || node.length !== 3 || node[0] !== '⿵' || (node[1] !== '冂' && node[1] !== '𰀃')) return null
  const child = node[2]
  const dotBar = Array.isArray(child) && !noted(child) && child.length === 3 && child[0] === '⿱' && child[1] === '丶'
    && (child[2] === '㇐' || child[2] === '一')
  if (child !== '亠' && child !== '丄' && !dotBar) return null
  const foot = child === '丄' ? '円' : ['⿵', '冂', dotBar ? child : DOT_BAR]
  if (node[1] === '𰀃') return ['⿱', '一', foot]
  return dotBar ? null : foot
}

/** Whether a node is a dot over a bar inside 冂. @param {any} node */
const isDotted = node => Array.isArray(node) && !noted(node) && node[0] === '⿵' && node[1] === '冂' && Array.isArray(node[2])
  && !noted(node[2]) && node[2][0] === '⿱' && node[2][1] === '丶' && (node[2][2] === '㇐' || node[2][2] === '一')

/**
 * ⿵冂亠, or a stack standing on it, with 円 in its place, and the foot it is to stand on:
 * ⿱𥫗⿱龶⿵冂亠 as 箐 is written. 𦬒 over 𰀃 draws the strokes of 艹 over 龶 over 冂 and is read so. Null for any other node.
 * @param {any} node
 * @returns {{ twin: any, foot: any } | null}
 */
export function yenTwin(node) {
  if (isDotted(node)) return { twin: '円', foot: node }
  if (!Array.isArray(node) || noted(node) || node.length !== 3 || node[0] !== '⿱') return null
  const below = jiongLid(node[2]) ?? node[2]
  if (node[1] === '𦬒' && Array.isArray(below) && below.length === 3 && below[0] === '⿱' && below[1] === '一'
    && (below[2] === '円' || isDotted(below[2]))) {
    return { twin: ['⿱', '艹', ['⿱', '龶', '円']], foot: below[2] }
  }
  if (isDotted(below)) return { twin: ['⿱', node[1], '円'], foot: below }
  const inner = yenTwin(below)
  return inner && isDotted(inner.foot) ? { twin: ['⿱', node[1], inner.twin], foot: inner.foot } : null
}

/**
 * A stack standing on 円, written 円 or ⿵冂丄, in the shape `yenTwin` returns. Null for any other node.
 * @param {any} node
 * @returns {{ twin: any[], foot: string } | null}
 */
export function yenStanding(node) {
  if (!Array.isArray(node) || noted(node) || node.length !== 3 || node[0] !== '⿱') return null
  if (node[2] === '円' || jiongLid(node[2]) === '円') return { twin: ['⿱', node[1], '円'], foot: '円' }
  const inner = yenStanding(node[2])
  return inner && { twin: ['⿱', node[1], inner.twin], foot: '円' }
}

/**
 * The 円 or 月 a glyph stands on: the contours above it and of it, the box its frame fills (from
 * the shoulder, where a leg sweeps out) and how high in it the bar of 円 stands, null under 月.
 * `among` names the contours the foot may be made of, all unless given; it holds the lowest of them.
 * @param {Glyph} glyph
 * @param {number[]} [among]
 * @returns {{ top: number[], foot: number[], box: number[], bar: number | null } | null}
 */
export function yenFoot(glyph, among = glyph?.contours?.map((_, i) => i)) {
  if (!glyph?.contours?.length || !among.length) return null
  const boxes = glyph.contours.map(c => pointsBox(c.light)), whole = union(boxes)
  const middle = (/** @type {number[]} */ b) => (b[1] + b[3]) / 2
  // Some faces write the frame in strokes laid over one another, others in one outline.
  const joins = (/** @type {number[]} */ b, /** @type {number[]} */ to) => middle(b) < to[3]
    && ((b[0] + b[2] > 2 * to[0] && b[0] + b[2] < 2 * to[2]) || (b[0] < to[2] && b[2] > to[0] && b[1] < to[3] && b[3] > to[1]))
  let box = among.map(i => boxes[i]).reduce((low, b) => b[1] < low[1] ? b : low), foot = /** @type {number[]} */ ([])
  for (let grew = true; grew;) {
    foot = among.filter(i => joins(boxes[i], box))
    const next = union([box, ...foot.map(i => boxes[i])])
    grew = next.some((v, i) => v !== box[i])
    box = next
  }
  const top = boxes.map((_, i) => i).filter(i => !foot.includes(i))
  const height = (box[3] - box[1]) / (whole[3] - whole[1])
  if (!top.length || height < FOOT[0] || height > FOOT[1] || box[2] - box[0] < FOOT[0] * (whole[2] - whole[0])) return null
  let shoulder = box[2]
  for (const i of foot) {
    const points = glyph.contours[i].light
    for (let k = 0; k < points.length; k += 2) if (points[k + 1] > middle(box)) shoulder = Math.min(shoulder, points[k])
  }
  const part = { contours: foot.map(i => glyph.contours[i]), box }
  if (!standsOpen(part, box)) return null
  return { top, foot, box: [shoulder, box[1], box[2], box[3]], bar: drawsYen(part, box) ? barHeight(part, box) : null }
}

/** Whether a foot is a frame on two legs with strokes under its roof, as 円 and 月 are and 口 and 木 are not.
 * @param {Glyph} part @param {number[]} box */
function standsOpen(part, box) {
  const mask = fill(rings(part.contours, part.contours.map(c => c.light), 6), RASTER, box)
  const at = (/** @type {number} */ share) => Math.trunc(share * RASTER)
  const inked = (/** @type {number[]} */ [x0, x1], /** @type {number[]} */ [y0, y1]) => {
    for (let row = at(y0); row < at(y1); row++) for (let col = at(x0); col < at(x1); col++) if (mask[row * RASTER + col]) return true
    return false
  }
  let open = false
  for (let col = at(0.3); col < at(0.6); col++) open ||= inkRuns(row => mask[(at(0.75) + row) * RASTER + col], RASTER - at(0.75)).length === 0
  return open && inked([0, 0.3], [0.75, 0.9]) && inked([0.7, 1], [0.75, 0.9])
    && [0.38, 0.5, 0.62].some(x => inkRuns(row => mask[row * RASTER + at(x)], RASTER).length > 1)
}

/** Where in a character, as shares of its width and height (y up), a description stands a part on 円.
 * @param {any} node @param {number[]} [cell] @returns {number[][]} */
export function yenCells(node, cell = [0, 0, 1, 1]) {
  if (Array.isArray(node) && node[0] === '〾') return yenCells(node[1], cell)
  // A turned part settles its own feet before it is turned.
  if (!Array.isArray(node) || node.length < 3) return []
  const [op, ...children] = node, last = children.length - 1
  const within = (/** @type {number[]} */ [a, b, c, d]) => [cell[0] + a * (cell[2] - cell[0]), cell[1] + b * (cell[3] - cell[1]),
    cell[0] + c * (cell[2] - cell[0]), cell[1] + d * (cell[3] - cell[1])]
  const stands = (op === '⿱' || op === '⿳') && (children[last] === '円' || jiongLid(children[last]) === '円' || yenTwin(node)?.foot === '円')
  return children.flatMap((child, i) => {
    if (i === last && stands) return [within([0, 0, 1, 0.75])]
    if (op === '⿰' || op === '⿲') return yenCells(child, within(i === 0 ? [0, 0, 0.5, 1] : i === last ? [0.4, 0, 1, 1] : [0.25, 0, 0.75, 1]))
    if (op === '⿱' || op === '⿳') return yenCells(child, within(i === 0 ? [0, 0.35, 1, 1] : i === last ? [0, 0, 1, 1] : [0, 0.2, 1, 0.8]))
    if (op === '⿻' || (!i && op !== '⿺')) return yenCells(child, cell)
    if (op === '⿺' && !i) return yenCells(child, within([0, 0, 0.6, 1]))
    return op === '㇯' ? [] : yenCells(child, within(op === '⿸' || op === '⿺' ? [0.25, 0, 1, 1] : [0.1, 0, 0.9, 1]))
  })
}

/** How thick the left leg and the roof of a frame are drawn in one weight master.
 * @param {Contour[]} contours @param {'light' | 'heavy'} master @returns {number[] | null} */
function frameStems(contours, master) {
  const box = union(contours.map(c => pointsBox(c[master]))), size = 2 * RASTER
  const mask = fill(rings(contours, contours.map(c => c[master]), 6), size, box)
  const first = (/** @type {(i: number, at: number) => number} */ at) => {
    const runs = []
    for (let k = Math.trunc(0.35 * size); k < 0.65 * size; k++) {
      const run = inkRuns(i => at(i, k), size)[0]
      if (run) runs.push(run[1] - run[0])
    }
    return runs.length ? Math.min(...runs) : 0
  }
  const leg = first((col, row) => mask[row * size + col]) * (box[2] - box[0]) / size
  const roof = first((row, col) => mask[row * size + col]) * (box[3] - box[1]) / size
  return leg && roof ? [leg, roof] : null
}

/**
 * `glyph` with the 月 (or the 円 with a swept leg) it stands on replaced by 円: `yen`'s contours in
 * the box of the foot, weighted to its strokes. Null where either cannot be measured.
 * @param {Glyph} glyph
 * @param {{ top: number[], foot: number[], box: number[] }} cut
 * @param {{ contours: Contour[], box: number[] }} yen
 * @returns {Contour[] | null}
 */
export function onYen(glyph, cut, yen) {
  const old = cut.foot.map(i => glyph.contours[i])
  const own = [frameStems(yen.contours, 'light'), frameStems(yen.contours, 'heavy')]
  const asked = [frameStems(old, 'light'), frameStems(old, 'heavy')]
  if (![...own, ...asked].every(Boolean)) return null
  const scale = [0, 1].map(axis => (cut.box[axis + 2] - cut.box[axis]) / (yen.box[axis + 2] - yen.box[axis]))
  const master = (/** @type {number} */ m) => {
    const weight = [0, 1].map(axis => {
      const light = /** @type {any} */ (own[0])[axis], heavy = /** @type {any} */ (own[1])[axis]
      const want = /** @type {any} */ (asked[m])[axis] / scale[axis]
      return heavy - light > 1 ? Math.max(-0.3, Math.min(2.5, (want - light) / (heavy - light))) : 0
    })
    const drawn = yen.contours.map(c => Float64Array.from(c.light, (v, k) => v + (c.heavy[k] - v) * weight[k % 2]))
    // Weight moves the outline, and the frame keeps to the box in both masters alike.
    const from = m ? yen.box : union(drawn.map(pointsBox))
    return drawn.map(points => points.map((v, k) => {
      const axis = k % 2, span = cut.box[axis + 2] - cut.box[axis]
      return cut.box[axis] + (v - from[axis]) * span / (from[axis + 2] - from[axis])
    }))
  }
  const light = master(0), heavy = master(1)
  return [...cut.top.map(i => glyph.contours[i]), ...yen.contours.map((c, i) => ({ ...c, light: light[i], heavy: heavy[i] }))]
}

/** How high in `box` the bar under the roof of a 円 stands, as a share of the height.
 * @param {Glyph} glyph @param {number[]} box */
function barHeight(glyph, box) {
  const mask = fill(rings(glyph.contours, glyph.contours.map(c => c.light), 6), RASTER, box)
  const runs = COLUMNS.map(at => inkRuns(row => mask[row * RASTER + Math.trunc(at * RASTER)], Math.trunc(ABOVE_HOOK * RASTER))[1])
  const read = runs.filter(Boolean)
  return read.length ? 1 - read.reduce((sum, [a, b]) => sum + (a + b) / 2, 0) / read.length / RASTER : null
}

/** How high the bar of a 円 stands in it, null for any other drawing. @param {Glyph} glyph */
export function yenBar(glyph) {
  const box = union(glyph.contours.map(c => pointsBox(c.light)))
  return drawsYen(glyph, box) ? barHeight(glyph, box) : null
}

/** The stretches of ink among `count` cells, as [start, end) pairs.
 * @param {(i: number) => number} at @param {number} count */
function inkRuns(at, count) {
  const out = /** @type {number[][]} */ ([])
  for (let i = 0, inside = false; i < count; i++) {
    const ink = Boolean(at(i))
    if (ink && !inside) out.push([i, i])
    if (ink) out[out.length - 1][1] = i + 1
    inside = ink
  }
  return out
}

/**
 * The bar of 円 for a frame already placed: a plain stroke as thick and as sloped as the face's own
 * 一, without its serif, from the middle of one leg to the middle of the other.
 * @param {Glyph} stroke 一
 * @param {any[]} frame the placed parts of 冂
 * @param {number[]} box their bounds
 * @param {number} y the height of the bar's middle
 * @param {number} press the frame's height as a share of a whole character's
 */
export function wallBar(stroke, frame, box, y, press) {
  const middle = (/** @type {'light' | 'heavy'} */ master) => {
    const b = union(stroke.contours.map(c => pointsBox(c[master])))
    const mask = fill(rings(stroke.contours, stroke.contours.map(c => c[master]), 6), RASTER, b)
    const cell = (b[3] - b[1]) / RASTER
    return [0.3, 0.5, 0.7].map(at => {
      const runs = inkRuns(row => mask[row * RASTER + Math.trunc(at * RASTER)], RASTER)
      if (!runs.length) return null
      const from = runs[0][0], to = runs[runs.length - 1][1]
      return { at: b[3] - (from + to) / 2 * cell, thick: (to - from) * cell, run: 0.4 * (b[2] - b[0]) }
    })
  }
  const light = middle('light'), heavy = middle('heavy')
  if (![...light, ...heavy].every(Boolean)) return null
  const [a, m, b] = /** @type {any[]} */ (light), [sx, sy] = scaleOf(frame[0])
  // A bar thins less than its frame shrinks, and a hairline not at all.
  const scale = Math.max(Math.min(1, HAIRLINE / m.thick), Math.sqrt(press))
  // The bar lies at the roof's slope, which a flat or a narrow frame changes.
  const slope = (b.at - a.at) / a.run * Math.min(1, sy / sx)
  const mask = fill(frame.flatMap(p => rings(p.part.contours, drawnContours(p), 6)), RASTER, box)
  const cellX = (box[2] - box[0]) / RASTER, cellY = (box[3] - box[1]) / RASTER
  const rise = slope * (box[2] - box[0]) / 2
  const wall = (/** @type {number} */ at, /** @type {boolean} */ right) => {
    const row = Math.max(0, Math.min(RASTER - 1, Math.floor((box[3] - at) / cellY)))
    const runs = inkRuns(col => mask[row * RASTER + col], RASTER), run = right ? runs[runs.length - 1] : runs[0]
    return run && box[0] + (run[0] + run[1]) / 2 * cellX
  }
  const x0 = wall(y - rise, false), x1 = wall(y + rise, true)
  if (x0 === undefined || x1 === undefined || !(x1 - x0 > (box[2] - box[0]) / 2)) return null
  // Drawn at full width, and `scale` of its height: the corners below stand for y before pressing.
  const half = slope * (x1 - x0) / 2 / scale
  const corners = (/** @type {number} */ thick) => {
    const t = thick / 2
    return Float64Array.from([0, -half - t, 0, -half + t, x1 - x0, half + t, x1 - x0, half - t])
  }
  const contour = { ops: [['M', 1], ['L', 1], ['L', 1], ['L', 1]], light: corners(m.thick), heavy: corners(/** @type {any} */ (heavy[1]).thick) }
  const part = makePart([contour]), reach = (Math.abs(half) + m.thick / 2) * scale
  return { part, target: [x0, y - reach, x1, y + reach] }
}

/** The characters a description holding 円 or a lid under 冂 is drawn from, for the loader to fetch first.
 * @param {any} node @returns {string[]} */
export function yenSources(node) {
  const lid = jiongLid(node)
  const drawn = lid ?? node
  const own = drawn === '円' || (Array.isArray(drawn) && drawn[2] === '円')
  return [...(own ? ['円', '靑', '冂'] : []), ...(lid ? ['冂', '丶', '一', '丹'] : [])]
}

/** Which contour of 丹 is its dot: small, solid and in the middle of the upper half; -1 where none stands alone.
 * @param {Glyph} dan @returns {number} */
export function danDot(dan) {
  const boxes = dan.contours.map(c => pointsBox(c.light)), [x0, y0, x1, y1] = union(boxes)
  const turns = dan.contours.map(({ light: p }) => {
    let sum = 0
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length
      sum += p[i] * p[j + 1] - p[j] * p[i + 1]
    }
    return sum
  })
  // A counter runs against the outline round it.
  const solid = Math.sign(turns.reduce((most, a) => Math.abs(a) > Math.abs(most) ? a : most, 0))
  const found = boxes.flatMap((b, i) => Math.sign(turns[i]) === solid && b[2] - b[0] < (x1 - x0) / 2 && b[3] - b[1] < (y1 - y0) / 2
    && b[1] + b[3] > y0 + y1 && Math.abs(b[0] + b[2] - x0 - x1) < 0.4 * (x1 - x0) ? [i] : [])
  return found.length === 1 ? found[0] : -1
}

/** The opening of ⿸ let out to a part's own seat over its two open sides: the outer part ends
 *  there, and what it covers need not.
 * @param {number[]} room @param {number[]} box */
export const openedRoom = (room, box) => [room[0], Math.min(room[1], box[1]), Math.max(room[2], box[2]), room[3]]

/** Which way each contour runs, as the sign of its area. @param {Contour[]} contours */
const turnsOf = contours => contours.map(({ light: p }) => {
  let sum = 0
  for (let i = 0; i < p.length; i += 2) {
    const j = (i + 2) % p.length
    sum += p[i] * p[j + 1] - p[j] * p[i + 1]
  }
  return Math.sign(sum)
})

/** The stem of 円 between its roof and its bar in one weight master: where its middle stands and how
 * thick it is. @param {Contour[]} contours @param {'light' | 'heavy'} master @param {number} bar
 * @returns {number[] | null} */
function yenStem(contours, master, bar) {
  const box = union(contours.map(c => pointsBox(c[master]))), mask = fill(rings(contours, contours.map(c => c[master]), 6), 4 * RASTER, box)
  const row = Math.trunc((1 - bar) / 2 * 4 * RASTER), runs = inkRuns(col => mask[(row + 8) * 4 * RASTER + col], 4 * RASTER)
  if (runs.length !== 3) return null
  const cell = (box[2] - box[0]) / (4 * RASTER)
  return [box[0] + (runs[1][0] + runs[1][1]) / 2 * cell, (runs[1][1] - runs[1][0]) * cell]
}

/** 円 as its frame and the 丄 inside it, for a view that addresses them apart. A face that writes 円
 * in strokes is divided between them; one that draws it in a single outline takes its own `frame`
 * 冂 and has the bar and the stem drawn where 円 has them. Null where neither can be read.
 * @param {Glyph} yen @param {Glyph | null} frame @param {Glyph | null} stroke 一 of the face
 * @returns {Contour[][] | null} */
export function splitYen(yen, frame, stroke) {
  const boxes = yen.contours.map(c => pointsBox(c.light)), box = union(boxes), turns = turnsOf(yen.contours)
  // The legs, and a roof where it is a stroke of its own.
  const [width, height] = [box[2] - box[0], box[3] - box[1]]
  const outer = boxes.map(b => b[3] - b[1] > 0.6 * height || (b[2] - b[0] > 0.6 * width && b[1] > box[1] + 0.75 * height))
  if (turns.every(t => t === turns[0]) && outer.includes(true) && outer.includes(false)) {
    return [true, false].map(side => yen.contours.filter((_, i) => outer[i] === side))
  }
  const bar = yenBar(yen)
  if (bar === null || !frame || !stroke) return null
  const from = union(frame.contours.map(c => pointsBox(c.light)))
  const moved = (/** @type {Contour} */ c, /** @type {number[]} */ a, /** @type {number[]} */ b) => {
    const at = (/** @type {ArrayLike<number>} */ p) => Float64Array.from(p, (v, i) => b[i % 2] + (v - a[i % 2]) * (b[i % 2 + 2] - b[i % 2]) / (a[i % 2 + 2] - a[i % 2]))
    return { ...c, light: at(c.light), heavy: at(c.heavy) }
  }
  // As thick as the legs and the roof of 円 are.
  const legs = onYen(yen, { top: [], foot: yen.contours.map((_, i) => i), box }, { contours: frame.contours, box: from })
    ?? frame.contours.map(c => moved(c, from, box))
  const placed = { part: makePart(legs), source: box, target: box, weight: [0, 0] }
  const y = box[1] + bar * (box[3] - box[1]), level = wallBar(stroke, [placed], box, y, 1)
  const light = yenStem(yen.contours, 'light', bar), heavy = yenStem(yen.contours, 'heavy', bar)
  if (!level || !light || !heavy) return null
  // The stem hangs from the middle of the roof above it.
  const mask = fill(rings(legs, legs.map(c => c.light), 6), RASTER, box), col = Math.trunc((light[0] - box[0]) / (box[2] - box[0]) * RASTER)
  const roof = inkRuns(row => mask[row * RASTER + col], RASTER)[0]
  if (!roof) return null
  const top = box[3] - (roof[0] + roof[1]) / 2 / RASTER * (box[3] - box[1])
  const sides = (/** @type {number} */ thick) => Float64Array.from([light[0] - thick / 2, y, light[0] - thick / 2, top, light[0] + thick / 2, top, light[0] + thick / 2, y])
  const ops = [['M', 1], ['L', 1], ['L', 1], ['L', 1]]
  // Wound as the frame is, so that they add to it.
  const [turn] = turnsOf([legs.reduce((a, b) => a.light.length > b.light.length ? a : b)])
  const wound = (/** @type {Contour} */ c) => {
    if (turnsOf([c])[0] === turn) return c
    const back = (/** @type {ArrayLike<number>} */ p) => Float64Array.from(p, (_, i) => p[p.length - 2 - (i - i % 2) + i % 2])
    return { ...c, light: back(c.light), heavy: back(c.heavy) }
  }
  return [legs, [...level.part.contours.map((/** @type {Contour} */ c) => moved(c, level.part.box, level.target)),
    { ops, light: sides(light[1]), heavy: sides(heavy[1]) }].map(wound)]
}

/** 龶 as the strokes above its lowest bar and that bar, for 𦬒 over 𰀃, which divide it so. Null
 * where no line between the two lowest bars crosses the stem alone.
 * @param {Glyph} glyph @returns {Contour[][] | null} */
export function splitLowestBar(glyph) {
  const boxes = glyph.contours.map(c => pointsBox(c.light)), box = union(boxes), size = 4 * RASTER
  const width = box[2] - box[0], height = box[3] - box[1]
  const inked = (/** @type {'light' | 'heavy'} */ master) => fill(rings(glyph.contours, glyph.contours.map(c => c[master]), 6), size, box)
  const light = inked('light'), heavy = inked('heavy')
  // The gap over the lowest bar, read on either side of the stem.
  const gaps = [0.25, 0.75].map(at => {
    const runs = inkRuns(row => light[row * size + Math.trunc(at * size)], size)
    return runs.length < 2 ? null : [runs[runs.length - 2][1], runs[runs.length - 1][0]].map(row => box[3] - row / size * height)
  })
  const [left, right] = gaps
  if (!left || !right) return null
  for (const share of [0.5, 0.6, 0.4, 0.7, 0.3, 0.8, 0.2]) for (const lean of [0, 0.15, -0.15, 0.3, -0.3, 0.45, -0.45]) {
    const a = left[1] + (share - lean) * (left[0] - left[1]), b = right[1] + (share + lean) * (right[0] - right[1])
    const line = (/** @type {number} */ x) => a + (b - a) * (x - box[0] - 0.25 * width) / (0.5 * width)
    const [thin, thick] = [light, heavy].map(ink => {
      const runs = inkRuns(col => ink[Math.trunc((box[3] - line(box[0] + (col + 0.5) / size * width)) / height * size) * size + col], size)
      return runs.length === 1 ? runs[0].map(col => box[0] + col / size * width) : null
    })
    if (!thin || !thick) continue
    // What lies past the line is drawn up into the stem, whose two halves overlap by a little, so
    // that neither a seam nor a sliver shows.
    const lap = 0.01 * height
    return [1, -1].map(side => glyph.contours.map(c => {
      const held = (/** @type {ArrayLike<number>} */ p, /** @type {number[]} */ [x0, x1]) => {
        const out = Float64Array.from(p)
        for (let i = 0; i < p.length; i += 2) {
          if (side * p[i + 1] >= side * line(p[i]) - lap) continue
          out[i] = Math.max(x0, Math.min(x1, p[i]))
          out[i + 1] = line(out[i]) - side * lap
        }
        return out
      }
      return { ...c, light: held(c.light, thin), heavy: held(c.heavy, thick) }
    }))
  }
  return null
}

/** The strokes a glyph writes above its foot as those of the lower of two operands and those of the
 * upper: what touches the lowest of them, and the rest. Null where the two touch or do not stand
 * one over the other.
 * @param {Contour[]} contours @returns {number[][] | null} the upper's and the lower's contours */
export function splitStack(contours) {
  if (contours.length < 2) return null
  const boxes = contours.map(c => pointsBox(c.light)), box = union(boxes), size = 2 * RASTER
  const inks = contours.map(c => fill(rings([c], [c.light], 6), size, box))
  const lower = new Set([boxes.reduce((low, b, i) => b[1] < boxes[low][1] ? i : low, 0)])
  for (let grew = true; grew;) {
    grew = false
    for (let i = 0; i < contours.length; i++) {
      if (lower.has(i) || ![...lower].some(j => inks[i].some((/** @type {number} */ v, /** @type {number} */ k) => v && inks[j][k]))) continue
      lower.add(i)
      grew = true
    }
  }
  const upper = contours.flatMap((_, i) => lower.has(i) ? [] : [i])
  if (!upper.length) return null
  const middle = (/** @type {number[]} */ held) => { const b = union(held.map(i => boxes[i])); return (b[1] + b[3]) / 2 }
  const low = union([...lower].map(i => boxes[i])), high = union(upper.map(i => boxes[i]))
  // The upper operand spans the width and lies above the bars of the lower.
  if (middle(upper) < low[3] - 0.3 * (low[3] - low[1]) || high[2] - high[0] < 0.6 * (low[2] - low[0])) return null
  return [upper, [...lower].sort((a, b) => a - b)]
}

/** The seat of a 円 at the foot of a stack whose cut is narrower than its cell: the few characters
 * standing on 円 tell little of its width, which is set midway between theirs and the cell's.
 * @param {number[]} own the cut @param {number[]} cell @returns {number[]} */
export function yenSpread(own, cell) {
  const width = Math.sqrt((own[2] - own[0]) * (cell[2] - cell[0])), middle = (cell[0] + cell[2]) / 2
  return cell[2] - cell[0] > own[2] - own[0] ? [middle - width / 2, cell[1], middle + width / 2, cell[3]] : [own[0], cell[1], own[2], cell[3]]
}

/** The share of the counter over a bar its dot is high: more where the counter is only a few
 * strokes high, so that the dot is still read as one. @param {number} strokes @returns {number} */
export const dotShare = strokes => 0.72 + 0.24 * Math.max(0, Math.min(1, (4 - strokes) / 3))
