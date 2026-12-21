// @ts-check
// Structural and raster metrics for the JS ablation benchmark and rule-deletion gate.
import { EM, EM_BOX, drawnBox, fill, groupRings, iou, union } from './geometry.js'

/**
 * Rasterize `parts` into `box` (subtracting `cut` parts), matching Python `compose.raster`.
 * @param {any[]} parts
 * @param {number} [size]
 * @param {number[]} [box]
 */
export function rasterInBox(parts, size = 96, box = EM_BOX) {
  const n = size * size
  const ink = new Uint8Array(n), taken = new Uint8Array(n)
  for (const part of parts) {
    const rings = groupRings([part])
    if (!rings.length) continue
    const mask = fill(rings, size, box)
    const dst = part.cut ? taken : ink
    for (let i = 0; i < n; i++) if (mask[i]) dst[i] = 1
  }
  for (let i = 0; i < n; i++) if (taken[i]) ink[i] = 0
  return ink
}

/**
 * Union of drawn boxes of non-cut `parts`, or null when empty.
 * @param {any[]} parts
 * @returns {number[] | null}
 */
export function inkBox(parts) {
  const boxes = parts.filter(p => !p.cut).map(drawnBox).filter(b => b[2] > b[0] && b[3] > b[1])
  return boxes.length ? union(boxes) : null
}

/**
 * Fixed-em IoU between `drawnParts` and `truthParts`.
 * Keeps position and scale errors visible (unlike aligned IoU).
 * @param {any[]} drawnParts
 * @param {any[]} truthParts
 * @param {number} [size]
 * @param {number[]} [box]
 */
export function fixedIoU(drawnParts, truthParts, size = 96, box = EM_BOX) {
  return iou(rasterInBox(drawnParts, size, box), rasterInBox(truthParts, size, box))
}

/**
 * Aligned IoU: stretches each drawing to its own ink box before rasterizing, scoring shape alone.
 * @param {any[]} drawnParts
 * @param {any[]} truthParts
 * @param {number} [size]
 */
export function alignedIoU(drawnParts, truthParts, size = 96) {
  const aBox = inkBox(drawnParts), bBox = inkBox(truthParts)
  if (!aBox || !bBox) return 0
  return iou(rasterInBox(drawnParts, size, aBox), rasterInBox(truthParts, size, bBox))
}

/**
 * Ratio of drawn outer width to reference outer width.
 * @param {any[]} drawnParts
 * @param {any[]} truthParts
 */
export function frameWidthRatio(drawnParts, truthParts) {
  const a = inkBox(drawnParts), b = inkBox(truthParts)
  if (!a || !b) return 0
  return (a[2] - a[0]) / Math.max(b[2] - b[0], 1)
}

/**
 * Inner ink occupancy relative to an enclosing cavity box `[x0, y0, x1, y1]`.
 * @param {any[]} innerParts
 * @param {number[] | null} cavityBox
 */
export function innerCavityOccupancy(innerParts, cavityBox) {
  const box = inkBox(innerParts)
  if (!box || !cavityBox) return null
  const cw = Math.max(cavityBox[2] - cavityBox[0], 1)
  const ch = Math.max(cavityBox[3] - cavityBox[1], 1)
  const iw = Math.max(box[2] - box[0], 0)
  const ih = Math.max(box[3] - box[1], 0)
  return {
    widthRatio: iw / cw,
    heightRatio: ih / ch,
    areaRatio: (iw * ih) / (cw * ch),
  }
}

/**
 * Median horizontal and vertical stroke run lengths in font units from a raster mask.
 * @param {Uint8Array} mask
 * @param {number} size
 * @param {number} [span]
 * @returns {[number, number]}
 */
export function stemWidths(mask, size, span = EM) {
  const unit = span / size
  /** @type {number[]} */ const horiz = []
  /** @type {number[]} */ const vert = []
  for (let r = 0; r < size; r++) {
    let run = 0
    for (let c = 0; c <= size; c++) {
      const on = c < size && mask[r * size + c] === 1
      if (on) run++
      else if (run > 0) { horiz.push(run * unit); run = 0 }
    }
  }
  for (let c = 0; c < size; c++) {
    let run = 0
    for (let r = 0; r <= size; r++) {
      const on = r < size && mask[r * size + c] === 1
      if (on) run++
      else if (run > 0) { vert.push(run * unit); run = 0 }
    }
  }
  return [median(horiz), median(vert)]
}

/**
 * Drawn vs reference stroke-width ratio `[horizontalRunRatio, verticalRunRatio]`.
 * @param {any[]} drawnParts
 * @param {any[]} truthParts
 * @param {number} [size]
 * @returns {[number, number]}
 */
export function strokeWidthRatio(drawnParts, truthParts, size = 160) {
  const d = stemWidths(rasterInBox(drawnParts, size, EM_BOX), size)
  const t = stemWidths(rasterInBox(truthParts, size, EM_BOX), size)
  return [t[0] > 0 ? d[0] / t[0] : 1, t[1] > 0 ? d[1] / t[1] : 1]
}

/**
 * Minimum box-level clearance between disjoint non-cut parts, normalized by `stem`.
 * Returns `null` for single-part drawings.
 * @param {any[]} parts
 * @param {number} [stem]
 */
export function minInterPartClearance(parts, stem = 80) {
  const boxes = parts.filter(p => !p.cut).map(drawnBox)
  if (boxes.length < 2) return null
  let best = Infinity
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i], b = boxes[j]
      const dx = Math.max(0, Math.max(a[0] - b[2], b[0] - a[2]))
      const dy = Math.max(0, Math.max(a[1] - b[3], b[1] - a[3]))
      const gap = Math.hypot(dx, dy)
      if (gap < best) best = gap
    }
  }
  return Number.isFinite(best) ? best / Math.max(stem, 1) : null
}

/**
 * Quantile `q` in `[0, 1]` of numeric array `values`.
 * @param {number[]} values
 * @param {number} q
 */
export function quantile(values, q) {
  if (!values.length) return 0
  const sorted = values.slice().sort((a, b) => a - b)
  const pos = (sorted.length - 1) * q
  const lo = Math.floor(pos), hi = Math.ceil(pos)
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo)
}

/** @param {number[]} values */
export const median = values => quantile(values, 0.5)

/** @param {number} x */
const round3 = x => Math.round(x * 1000) / 1000

/**
 * Aggregate per-character benchmark rows into summary statistics.
 * @param {Array<{
 *   ok: boolean,
 *   fixedIoU?: number,
 *   alignedIoU?: number,
 *   frameWidthRatio?: number,
 *   strokeRatio?: [number, number],
 *   minClearance?: number | null,
 * }>} rows
 */
export function summarizeMetrics(rows) {
  const ok = rows.filter(r => r.ok)
  if (!ok.length) {
    return {
      count: rows.length,
      drawn: 0,
      coverage: 0,
      fixedMean: 0,
      fixedP10: 0,
      alignedMean: 0,
      alignedP10: 0,
      frameWidthMedian: 0,
      strokeRatioMedian: [0, 0],
    }
  }
  const fixed = ok.map(r => r.fixedIoU ?? 0)
  const aligned = ok.map(r => r.alignedIoU ?? 0)
  const widths = ok.map(r => r.frameWidthRatio ?? 1)
  const rx = ok.map(r => r.strokeRatio?.[0] ?? 1)
  const ry = ok.map(r => r.strokeRatio?.[1] ?? 1)
  /** @param {number[]} arr */
  const mean = arr => arr.reduce((s, v) => s + v, 0) / arr.length
  return {
    count: rows.length,
    drawn: ok.length,
    coverage: round3(ok.length / Math.max(rows.length, 1)),
    fixedMean: round3(mean(fixed)),
    fixedP10: round3(quantile(fixed, 0.1)),
    alignedMean: round3(mean(aligned)),
    alignedP10: round3(quantile(aligned, 0.1)),
    frameWidthMedian: round3(median(widths)),
    strokeRatioMedian: [round3(median(rx)), round3(median(ry))],
  }
}

/**
 * Evaluate whether `candidate` (with a rule disabled) passes the deletion gate against `baseline`.
 * @param {ReturnType<typeof summarizeMetrics>} baseline
 * @param {ReturnType<typeof summarizeMetrics>} candidate
 * @param {{ fixedMean?: number, fixedP10?: number, alignedMean?: number, alignedP10?: number }} [tolerances]
 */
export function ablationVerdict(baseline, candidate, tolerances = {}) {
  const tol = {
    fixedMean: tolerances.fixedMean ?? 0.005,
    fixedP10: tolerances.fixedP10 ?? 0.01,
    alignedMean: tolerances.alignedMean ?? 0.005,
    alignedP10: tolerances.alignedP10 ?? 0.01,
  }
  const deltas = {
    drawn: candidate.drawn - baseline.drawn,
    fixedMean: round3(candidate.fixedMean - baseline.fixedMean),
    fixedP10: round3(candidate.fixedP10 - baseline.fixedP10),
    alignedMean: round3(candidate.alignedMean - baseline.alignedMean),
    alignedP10: round3(candidate.alignedP10 - baseline.alignedP10),
  }
  /** @type {string[]} */ const reasons = []
  if (candidate.drawn < baseline.drawn) reasons.push(`coverage dropped (${candidate.drawn}/${candidate.count} < ${baseline.drawn}/${baseline.count})`)
  if (candidate.fixedMean < baseline.fixedMean - tol.fixedMean) reasons.push(`fixedMean regressed by ${deltas.fixedMean}`)
  if (candidate.fixedP10 < baseline.fixedP10 - tol.fixedP10) reasons.push(`fixedP10 regressed by ${deltas.fixedP10}`)
  if (candidate.alignedMean < baseline.alignedMean - tol.alignedMean) reasons.push(`alignedMean regressed by ${deltas.alignedMean}`)
  if (candidate.alignedP10 < baseline.alignedP10 - tol.alignedP10) reasons.push(`alignedP10 regressed by ${deltas.alignedP10}`)
  return { pass: reasons.length === 0, reasons, deltas }
}
