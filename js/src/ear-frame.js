// @ts-check
// Upper-right ear enclosure (⿹耳X, as in 聽's left half ⿹耳𤣩 / ⿹耳𡈼, ⿹耳王, ⿹耳一).
// Standalone 耳 in some faces (notably sans and serif) sets its rising bottom bar ㇀ near the foot
// of its right stem, leaving too little room below ㇀ for a held part; and for a flat part like 一
// the generic layout search can tuck it into a middle counter or outside 耳. Raising 耳's upper body
// when needed and seating the held part in the lower-left pocket under ㇀ and left of the descending
// right stem keeps every ⿹耳X legible across all six faces. `ear_frame.py` is the same in Python.

/** Minimum share of 耳's height reserved below ㇀'s lowest point for a full held part (cf. native 聽: 0.44–0.47). */
export const POCKET_FLOOR = 0.44
/** Minimum pocket floor for a single flat/rising bar (e.g. 一/㇀), keeping 耳 uncrushed with room for a rising 提. */
export const POCKET_FLOOR_FLAT = 0.25
/** Clearance from the descending right stem and from the underside of ㇀, in stem widths and frame shares. */
const CLEAR_X = 0.45, LEAST_CLEAR_X = 0.04
const CLEAR_Y = 0.35, LEAST_CLEAR_Y = 0.03
/** Left and bottom insets of the pocket from 耳's ink, matching native 聽 (stem extends slightly past the held foot). */
const LEFT_INSET = 0.02
const BOTTOM_INSET = 0.04

/** The stretches of ink on the line at `at` across the rings: along x for axis 0, along y for axis 1.
 *  @param {ArrayLike<number>[]} rings @param {number} axis @param {number} at
 *  @returns {[number, number][]} */
function runs(rings, axis, at) {
  /** @type {[number, number][]} */
  const met = []
  for (const ring of rings) for (let i = 0, n = ring.length; i < n; i += 2) {
    const j = (i + 2) % n, a = ring[i + 1 - axis], b = ring[j + 1 - axis]
    if ((a <= at) === (b <= at)) continue
    met.push([ring[i + axis] + (at - a) * (ring[j + axis] - ring[i + axis]) / (b - a), a <= at ? 1 : -1])
  }
  met.sort((p, q) => p[0] - q[0] || p[1] - q[1])
  /** @type {[number, number][]} */
  const out = []
  let wind = 0, from = 0
  for (const [x, way] of met) {
    if (!wind) from = x
    wind += way
    if (!wind && x > from) out.push([from, x])
  }
  return out
}

/**
 * Measure 耳's descending right stem and the underside of its rising ㇀ bar from its flattened ink
 * (`rings`, y up), returning the piecewise-linear lift (when ㇀ sits too low) and the pocket room
 * for the enclosed part. Null if the ink does not show 耳's descending right stem and bar.
 * @param {ArrayLike<number>[]} rings
 * @param {number} [floor]
 * @returns {{ move: (x: number, y: number) => [number, number], lifted: boolean, room: [number, number, number, number], riseTop: number } | null}
 */
export function earPocket(rings, floor = POCKET_FLOOR) {
  if (!rings.length) return null
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const ring of rings) for (let i = 0; i < ring.length; i += 2) {
    x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i])
    y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1])
  }
  const w = x1 - x0, h = y1 - y0
  if (!(w > 0 && h > 0)) return null

  // Locate the descending right vertical stem near the foot of 耳.
  /** @type {[number, number][]} */
  const stemRuns = []
  for (const frac of [0.04, 0.07, 0.10]) {
    const row = runs(rings, 0, y0 + frac * h)
    if (row.length) {
      const r = row[row.length - 1]
      if (r[0] > x0 + 0.45 * w) stemRuns.push(r)
    }
  }
  if (!stemRuns.length) return null
  let stemL = Infinity, stemR = -Infinity
  for (const [a, b] of stemRuns) { stemL = Math.min(stemL, a); stemR = Math.max(stemR, b) }
  const stemW = Math.max(stemR - stemL, 0.04 * w)

  // Scan vertically across the full left span to the descending right stem to find the underside of ㇀.
  const scanX0 = x0, scanX1 = stemL - 0.05 * w
  if (scanX1 <= scanX0) return null
  let tiMin = Infinity, tiRight = -Infinity
  for (let k = 0; k < 16; k++) {
    const x = scanX0 + (scanX1 - scanX0) * k / 15
    const col = runs(rings, 1, x)
    if (col.length) {
      tiMin = Math.min(tiMin, col[0][0])
      if (k >= 10) tiRight = Math.max(tiRight, col[0][0])
    }
  }
  if (!Number.isFinite(tiMin)) return null
  if (tiMin <= y0 + 0.02 * h || tiMin >= y0 + 0.70 * h) return null
  if (!Number.isFinite(tiRight)) tiRight = tiMin

  const targetFloor = y0 + floor * h
  const lifted = tiMin < targetFloor
  /** @type {(x: number, y: number) => [number, number]} */
  let move
  let pocketTop
  let pocketRightTop
  if (lifted) {
    const upperScale = (y1 - targetFloor) / (y1 - tiMin)
    const lowerScale = (targetFloor - y0) / (tiMin - y0)
    move = (_x, y) => {
      const ny = y >= tiMin
        ? targetFloor + (y - tiMin) * upperScale
        : y0 + (y - y0) * lowerScale
      return [0, ny - y]
    }
    pocketTop = targetFloor
    pocketRightTop = targetFloor + (tiRight - tiMin) * upperScale
  } else {
    move = () => [0, 0]
    pocketTop = tiMin
    pocketRightTop = tiRight
  }

  const clearX = Math.max(CLEAR_X * stemW, LEAST_CLEAR_X * w)
  const clearY = Math.max(CLEAR_Y * stemW, LEAST_CLEAR_Y * h)
  const rx0 = x0 + LEFT_INSET * w
  const rx1 = stemL - clearX
  const ry0 = y0 + BOTTOM_INSET * h
  const ry1 = pocketTop - clearY
  const riseTop = Math.max(ry1, pocketRightTop - clearY)
  if (rx1 <= rx0 + 0.10 * w || ry1 <= ry0 + 0.08 * h) return null
  return { move, lifted, room: [rx0, ry0, rx1, ry1], riseTop }
}
