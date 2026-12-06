// @ts-check
// General donor-cut scoring helpers: penalize deformation past STRETCH, penalize
// aspect outliers relative to the slot's consensus across native cuts, and let an
// operand's own native glyph beat an over-stretched host cut.
import { stretchOf } from './geometry.js'

/**
 * Log aspect ratio `log(width / height)` of a `[x0, y0, x1, y1]` box.
 * @param {number[]} box
 */
export function logAspect(box) {
  return Math.log(Math.max(box[2] - box[0], 1) / Math.max(box[3] - box[1], 1))
}

/**
 * Median of a non-empty numeric array.
 * @param {number[]} values
 */
function medianOf(values) {
  const sorted = values.slice().sort((a, b) => a - b)
  const mid = sorted.length >> 1
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2
}

/**
 * Continuous penalty when fitting `cutBox` into `targetBox` exceeds `stretchLimit`.
 * Zero within `stretchLimit`, so undeformed cuts outrank cuts that would distort or abort `learned()`.
 * @param {number[]} cutBox
 * @param {number[]} targetBox
 * @param {number} stretchLimit
 */
export function stretchPenalty(cutBox, targetBox, stretchLimit) {
  const s = stretchOf(cutBox, targetBox)
  return s > stretchLimit ? 2.0 * Math.log(s / stretchLimit) : 0
}

/**
 * Consensus median log-aspect of native (`v === 1`) candidate cuts, or `null` when fewer than 3 exist.
 * @param {Array<{ v: number, box: number[] }>} entries
 */
export function consensusLogAspect(entries) {
  const native = entries.filter(e => e.v === 1).map(e => logAspect(e.box))
  return native.length >= 3 ? medianOf(native) : null
}

/**
 * Mild outlier penalty when a cut deviates from the slot's consensus aspect AND is farther from
 * `targetLogAspect` than the consensus itself is.
 * @param {number} cutLogAspect
 * @param {number} targetLogAspect
 * @param {number | null} consensus
 */
export function consensusAspectPenalty(cutLogAspect, targetLogAspect, consensus) {
  if (consensus === null) return 0
  if (Math.abs(cutLogAspect - targetLogAspect) <= Math.abs(consensus - targetLogAspect)) return 0
  return 0.35 * Math.abs(cutLogAspect - consensus)
}

/**
 * Whether an operand's own native glyph should beat the best host cut because the host cut
 * exceeds `stretchLimit` while the own glyph fits within `stretchLimit`.
 * @param {number[]} hostBox
 * @param {number[]} ownBox
 * @param {number[]} targetBox
 * @param {number} stretchLimit
 */
export function preferOwnOverStretchedHost(hostBox, ownBox, targetBox, stretchLimit) {
  const hostStretch = stretchOf(hostBox, targetBox)
  if (hostStretch <= stretchLimit) return false
  const ownStretch = stretchOf(ownBox, targetBox)
  return ownStretch <= stretchLimit && ownStretch < hostStretch
}
