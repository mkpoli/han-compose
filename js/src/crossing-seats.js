// Places of the parts of a crossing (⿻木䀠), read from `crossing-seats.json`, and the warp that moves a
// part's strokes to them. A part is moved along the middle of its strokes, so a bar carried higher or
// a leg drawn longer keeps its thickness.
import table from './crossing-seats.json' with { type: 'json' }
import { EM_BOX, mapped, pointsBox, rings, windingOf } from './geometry.js'

/** @typedef {[string, [number[], number[]], [number[], number[]]]} SeatPart  a character, its knots across, its knots down */
/** @typedef {{ f: number[], p: SeatPart[] }} Seat */
/** @typedef {{ x: (v: number) => number, y: (v: number) => number }} Frame */
/** @typedef {{ middle: number, length: number } | null} Run */

const seats = /** @type {Record<string, Seat>} */ (/** @type {unknown} */ (table.seats))

/** Half a stroke in font units: how far a part's outline reaches past the middle of its outer strokes. */
const HALF = 30
/** The longest run across a stroke; a longer one runs along it. */
const ACROSS = 150
/** The greatest slope, against its length, of an edge that counts as level or upright. */
const EVEN = 0.12
/** Share of the square a region takes, both ways, to count as the whole of it. */
const WHOLE = 0.9
/** How far stroke thickness follows the size of a part: 0 keeps it, 1 scales it with the part. */
const THIN = 0.4

/** The table's entry for a crossing, its parts written either way round. @param {string} one @param {string} two */
export const crossingSeat = (one, two) => seats[`⿻${one}${two}`] ?? seats[`⿻${two}${one}`] ?? null

/** `z` through the knots `xs` to `ys`, by a monotone cubic (Fritsch and Carlson), straight beyond them.
 *  @param {number} z @param {number[]} xs @param {number[]} ys */
export function throughKnots(z, xs, ys) {
  const last = xs.length - 1
  const step = xs.slice(1).map((x, i) => x - xs[i])
  const slope = step.map((h, i) => (ys[i + 1] - ys[i]) / h)
  const tangent = xs.map((_, i) => {
    if (i === 0) return slope[0]
    if (i === last) return slope[last - 1]
    if (slope[i - 1] * slope[i] <= 0) return 0
    const before = step[i - 1], after = step[i]
    return 3 * (before + after) / ((2 * after + before) / slope[i - 1] + (after + 2 * before) / slope[i])
  })
  if (z <= xs[0]) return ys[0] + (z - xs[0]) * tangent[0]
  if (z >= xs[last]) return ys[last] + (z - xs[last]) * tangent[last]
  let i = 0
  while (z > xs[i + 1]) i++
  const u = (z - xs[i]) / step[i], w = 1 - u
  return ys[i] * (1 + 2 * u) * w * w + tangent[i] * step[i] * u * w * w
    + ys[i + 1] * (1 + 2 * w) * u * u - tangent[i + 1] * step[i] * w * u * u
}

/** The maps from the table's square into `region`. Alone in the square, a crossing keeps the margins it
 *  was measured with; in a smaller region it fills it.
 *  @param {Seat} seat @param {number[]} region @returns {Frame} */
export function crossingFrame(seat, region) {
  const [x0, y0, x1, y1] = seat.f, edge = HALF / 1000
  const alone = [0, 1].every(k => region[k + 2] - region[k] >= WHOLE * (EM_BOX[k + 2] - EM_BOX[k]))
  const into = alone ? mapped([x0 - edge, 1 - y1 - edge, x1 + edge, 1 - y0 + edge], [0, 0, 1, 1], EM_BOX) : region
  return {
    x: v => into[0] + (v - x0) / (x1 - x0) * (into[2] - into[0]),
    y: v => into[3] - (v - y0) / (y1 - y0) * (into[3] - into[1]),
  }
}

/** The box a part takes, for a part drawn from pieces of its own. @param {Frame} frame @param {SeatPart} part */
export const seatBox = (frame, [, [, across], [, down]]) =>
  [frame.x(across[0]) - HALF, frame.y(down[down.length - 1]) - HALF, frame.x(across[across.length - 1]) + HALF, frame.y(down[0]) + HALF]

/** `glyph`'s contours with its strokes moved to their places in the crossing.
 *  @param {any} glyph @param {Frame} frame @param {SeatPart} part @returns {any[]} */
export function seatedContours(glyph, frame, [, [across, toAcross], [down, toDown]]) {
  const [x0, y0, x1, y1] = glyph.box
  // From the middle of the first outer stroke to that of the last, as the table's knots run.
  const share = (/** @type {number} */ v, /** @type {number} */ from, /** @type {number} */ to) => (v - from - HALF) / Math.max(to - from - 2 * HALF, 1)
  const x = across.length < 2 ? (/** @type {number} */ v) => frame.x(toAcross[0]) + v - (x0 + x1) / 2
    : (/** @type {number} */ v) => frame.x(throughKnots(across[0] + share(v, x0, x1) * (across[across.length - 1] - across[0]), across, toAcross))
  const y = down.length < 2 ? (/** @type {number} */ v) => frame.y(toDown[0]) + v - (y0 + y1) / 2
    : (/** @type {number} */ v) => frame.y(throughKnots(down[0] + (1 - share(v, y0, y1)) * (down[down.length - 1] - down[0]), down, toDown))
  const scale = Math.sqrt(Math.abs((x(x1) - x(x0)) * (y(y1) - y(y0)) / Math.max((x1 - x0) * (y1 - y0), 1)))
  const keep = Math.min(1, scale) ** THIN
  const middles = strokeMiddles(glyph.contours)
  return glyph.contours.map((/** @type {any} */ contour, /** @type {number} */ n) => {
    const move = (/** @type {Float64Array} */ points) => points.map((v, i) => {
      const middle = middles[n][i >> 1][i % 2]
      return (i % 2 ? y : x)(middle) + (v - middle) * keep
    })
    const light = move(contour.light)
    return { ...contour, light, heavy: contour.heavy === contour.light ? light : move(contour.heavy) }
  })
}

/** For every point of every contour, the nearest point on the middle line of the stroke it bounds. A
 *  point no stroke crosses, as on a long end, is its own middle.
 *  @param {any[]} contours @returns {number[][][]} */
function strokeMiddles(contours) {
  const outer = windingOf(contours.map(c => c.light))
  const drawn = contours.map(c => ({ rings: rings([c], [c.light]), hole: windingOf([c.light]) !== outer }))
  const holes = drawn.filter(c => c.hole).flatMap(c => c.rings), solids = drawn.filter(c => !c.hole).flatMap(c => c.rings)
  return contours.map((contour, n) => {
    // An outline is cut by the holes inside it alone: 回 holds a second outline within its first hole.
    const own = pointsBox(contour.light)
    const inside = drawn.flatMap((c, i) => c.hole && within(pointsBox(contours[i].light), own) ? c.rings : [])
    const bounds = drawn[n].hole ? [...solids, ...holes] : [...drawn[n].rings, ...inside]
    const points = contour.light, count = points.length / 2
    const runs = [0, 1].map(axis => Array.from({ length: count }, (_, i) =>
      runAcross(bounds, axis, points[2 * i + axis], points[2 * i + 1 - axis])))
    for (const axis of [0, 1]) spreadAlongEdges(points, runs[axis], axis)
    return Array.from({ length: count }, (_, i) => {
      const x = points[2 * i], y = points[2 * i + 1]
      const dx = runs[0][i] ? runs[0][i].middle - x : 0, dy = runs[1][i] ? runs[1][i].middle - y : 0
      if (!runs[0][i] || !runs[1][i] || squareCorner(points, i)) return [x + dx, y + dy]
      // Across a slanted stroke both runs reach its middle line: drop the perpendicular onto it.
      const square = dx * dx + dy * dy
      return square < 1 ? [x, y] : [x + dx * dy * dy / square, y + dy * dx * dx / square]
    })
  })
}

/** Whether one box lies within another. @param {number[]} inner @param {number[]} outer */
const within = (inner, outer) => inner[0] >= outer[0] && inner[1] >= outer[1] && inner[2] <= outer[2] && inner[3] <= outer[3]

/** Whether an upright edge and a level one meet at point `i`: each stroke's middle holds one way.
 *  @param {Float64Array} points @param {number} i */
function squareCorner(points, i) {
  const count = points.length / 2
  const level = [(i + 1) % count, (i + count - 1) % count].map(j => {
    const across = Math.abs(points[2 * j] - points[2 * i]), up = Math.abs(points[2 * j + 1] - points[2 * i + 1])
    return up <= EVEN * across ? 1 : across <= EVEN * up ? -1 : 0
  })
  return level[0] * level[1] === -1
}

/** The shortest run of ink along `axis` that `v` bounds or lies in, at `at` on the other axis.
 *  @param {number[][]} bounds @param {number} axis @param {number} v @param {number} at @returns {Run} */
function runAcross(bounds, axis, v, at) {
  /** @type {Run} */
  let best = null
  for (const beside of [-1.7, 1.7]) {
    const cuts = crossingsAt(bounds, 1 - axis, at + beside)
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const length = cuts[i + 1] - cuts[i]
      if (v < cuts[i] - 9 || v > cuts[i + 1] + 9 || length > ACROSS || (best && length >= best.length)) continue
      best = { middle: (cuts[i] + cuts[i + 1]) / 2, length }
    }
  }
  return best
}

/** Where the line at `at` on `axis` meets the rings, in order along the other axis.
 *  @param {number[][]} bounds @param {number} axis @param {number} at */
function crossingsAt(bounds, axis, at) {
  const cuts = []
  for (const ring of bounds) {
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length, a = ring[i + axis], b = ring[j + axis]
      if ((a <= at) === (b <= at)) continue
      const from = ring[i + 1 - axis]
      cuts.push(from + (at - a) * (ring[j + 1 - axis] - from) / (b - a))
    }
  }
  return cuts.sort((a, b) => a - b)
}

/** A corner where one stroke runs into another moves with the edge it ends.
 *  @param {Float64Array} points @param {Run[]} runs @param {number} axis */
function spreadAlongEdges(points, runs, axis) {
  const count = runs.length
  for (let pass = 0; pass < 2; pass++) {
    const before = runs.slice()
    for (let i = 0; i < count; i++) {
      for (const j of [(i + 1) % count, (i + count - 1) % count]) {
        const along = Math.abs(points[2 * i + 1 - axis] - points[2 * j + 1 - axis])
        const aside = Math.abs(points[2 * i + axis] - points[2 * j + axis])
        const next = before[j], own = runs[i]
        if (next && aside <= EVEN * along && (!own || next.length < own.length)) runs[i] = next
      }
    }
  }
}
