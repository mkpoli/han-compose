// @ts-check
// Bottom-up 71-dim shape features (matching `compose_layout.py:shape`) for unseen compound
// subtrees, plus smooth ensemble-uncertainty blending when the 6-seed layout MLP disagrees.
import { drawnBox, fill, groupRings, union } from './geometry.js'

export const SHAPE_LEN = 71

/**
 * Compute `{ o, f }` matching `compose_layout.py` (`outlines` and `shape`) from placed `parts`
 * and total stroke `ink`. Returns `null` when `parts` have no non-cut extent.
 * @param {any[]} parts
 * @param {number} ink
 * @param {number} [shapeLen]
 * @returns {{ o: number, f: number[] } | null}
 */
export function shapeFeaturesFromParts(parts, ink, shapeLen = SHAPE_LEN) {
  const active = parts.filter(p => !p.cut)
  const boxes = active.map(drawnBox).filter(b => b[2] > b[0] && b[3] > b[1])
  if (!boxes.length) return null
  const b = union(boxes)
  const w = Math.max(b[2] - b[0], 1), h = Math.max(b[3] - b[1], 1)
  const o = active.reduce((sum, p) => sum + (p.part?.contours?.length ?? 0), 0)

  // Rasterize non-cut parts into 32x32 over `b`, subtracting any cut parts, then average 4x4 blocks into 8x8.
  const size = 32
  const n = size * size
  const mask = new Uint8Array(n)
  const taken = new Uint8Array(n)
  for (const part of parts) {
    const rings = groupRings([part], 2)
    if (!rings.length) continue
    const m = fill(rings, size, b)
    const dst = part.cut ? taken : mask
    for (let i = 0; i < n; i++) if (m[i]) dst[i] = 1
  }
  const grid = Array.from({ length: 64 }, () => 0)
  for (let br = 0; br < 8; br++) {
    for (let bc = 0; bc < 8; bc++) {
      let sum = 0
      for (let dr = 0; dr < 4; dr++) {
        const row = (br * 4 + dr) * size
        for (let dc = 0; dc < 4; dc++) {
          const idx = row + bc * 4 + dc
          if (mask[idx] && !taken[idx]) sum++
        }
      }
      grid[br * 8 + bc] = sum / 16
    }
  }

  const base = [
    1.0,
    b[0] / 1000,
    b[1] / 1000,
    b[2] / 1000,
    b[3] / 1000,
    Math.log(Math.max(ink, 1)) / 10,
    Math.log(w / h),
    ...grid,
  ]
  const f = shapeLen === base.length
    ? base
    : shapeLen < base.length
      ? base.slice(0, shapeLen)
      : [...base, ...Array.from({ length: shapeLen - base.length }, () => 0)]
  return { o, f }
}

/**
 * Blend `predictedBoxes` smoothly toward `fallbackBoxes` when the layout ensemble's RMS
 * seed disagreement `spread` (in font units) exceeds `low`.
 * @param {number[][]} predictedBoxes
 * @param {number[][]} fallbackBoxes
 * @param {number} spread
 * @param {number} [low]
 * @param {number} [high]
 */
export function blendByUncertainty(predictedBoxes, fallbackBoxes, spread, low = 55, high = 130) {
  if (!(spread > low) || high <= low) return predictedBoxes
  const alpha = Math.min(1, (spread - low) / (high - low))
  return predictedBoxes.map((box, i) => box.map((v, k) => v * (1 - alpha) + fallbackBoxes[i][k] * alpha))
}
