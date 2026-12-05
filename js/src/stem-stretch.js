// @ts-check
// Stem-preserving horizontal stretch for 2-wall frames (such as 冂, 口, 囗, 凵):
// detects left/right vertical walls from the column ink profile and routes extra
// horizontal width into the open interior span so upright stems do not bloat.
import { fill, rings } from './geometry.js'

/** Print/geometric faces where 3-zone horizontal warping preserves clean turns. */
export const STEM_STRETCH_FACES = new Set(['sans', 'serif', 'fangsong', 'woodblock'])

/**
 * Detect a clean 2-wall frame (`[x0..xL]` left wall, `(xL..xR)` open horizontal span,
 * `[xR..x1]` right wall) from a glyph `part`'s column ink profile.
 * Returns `{ xL, xR }` in `part.box` coordinates, or `null` if the glyph is not a 2-wall frame.
 * @param {any} part
 * @param {number} [size]
 * @returns {{ xL: number, xR: number } | null}
 */
export function detectTwoWallFrame(part, size = 64) {
  if (!part?.contours?.length || !part.box) return null
  const [x0, y0, x1, y1] = part.box
  const sw = x1 - x0, sh = y1 - y0
  if (sw <= 0 || sh <= 0) return null

  const polys = rings(part.contours, part.contours.map((/** @type {any} */ c) => c.light), 4)
  if (!polys.length) return null
  const mask = fill(polys, size, part.box)

  const colCov = Float64Array.from({ length: size }, (_, c) => {
    let sum = 0
    for (let r = 0; r < size; r++) sum += mask[r * size + c]
    return sum / size
  })

  // Find left tall vertical stem (>= 0.55 coverage) and where it drops to open interior (<= 0.35).
  let seenLeftStem = false
  let cL = -1
  for (let c = 0; c < size; c++) {
    if (colCov[c] >= 0.55) seenLeftStem = true
    else if (seenLeftStem && colCov[c] <= 0.35) { cL = c; break }
  }
  // Find right tall vertical stem from the right edge.
  let seenRightStem = false
  let cR = -1
  for (let c = size - 1; c >= 0; c--) {
    if (colCov[c] >= 0.55) seenRightStem = true
    else if (seenRightStem && colCov[c] <= 0.35) { cR = c; break }
  }

  if (cL <= 0 || cR < 0 || cR <= cL) return null
  if (cL > Math.round(0.35 * size) || (size - 1 - cR) > Math.round(0.35 * size)) return null
  if (cR - cL < Math.round(0.25 * size)) return null

  // Reject shapes with tall interior vertical stems (e.g. 日, 目, 田, 門).
  for (let c = cL + 1; c < cR; c++) {
    if (colCov[c] > 0.42) return null
  }

  // Step 1 cell into the open interior so inner stem edges stay strictly inside the wall zones.
  const cellW = sw / size
  const xL = x0 + (cL + 0.5) * cellW
  const xR = x0 + (cR + 0.5) * cellW
  return xR > xL + cellW ? { xL, xR } : null
}

/**
 * Warp a placed 2-wall frame horizontally in-place (cloning its `part` contours without mutating
 * cached glyphs) so that when `source -> target` is drawn, the side walls scale by
 * `min(sx, sy * 1.15)` and the extra width goes into the interior horizontal span.
 * Applies the identical mapping to `light` and `heavy` points so `balance()` keeps working.
 * Returns `true` if the part was warped.
 * @param {any} placedPart
 * @param {string} fontStyle
 */
export function applyStemPreservingStretch(placedPart, fontStyle) {
  if (!STEM_STRETCH_FACES.has(fontStyle) || !placedPart || placedPart.cut || placedPart.flips?.length) return false
  const [sx0, sy0, sx1, sy1] = placedPart.source
  const [tx0, ty0, tx1, ty1] = placedPart.target
  const sw = sx1 - sx0, sh = sy1 - sy0
  const tw = tx1 - tx0, th = ty1 - ty0
  if (sw <= 0 || sh <= 0 || tw <= 0 || th <= 0) return false

  const sx = tw / sw, sy = th / sh
  if (sx <= sy * 1.15) return false

  const walls = detectTwoWallFrame(placedPart.part)
  if (!walls) return false
  const { xL, xR } = walls

  // Target wall horizontal scale is the geometric mean of sx and sy: prevents affine bloating
  // while keeping upright stems strong on high-contrast faces (Serif, Woodblock).
  const sWall = Math.min(sx, Math.sqrt(sx * sy))
  const wallFrac = sWall / sx
  const newXL = sx0 + (xL - sx0) * wallFrac
  const newXR = sx1 - (sx1 - xR) * wallFrac
  if (newXR <= newXL + 1 || newXR - newXL <= (xR - xL) * 1.02) return false

  const midScale = (newXR - newXL) / (xR - xL)
  /** @param {number} x */
  const warpX = x => {
    if (x <= xL) return sx0 + (x - sx0) * wallFrac
    if (x >= xR) return sx1 - (sx1 - x) * wallFrac
    return newXL + (x - xL) * midScale
  }
  /** @param {Float64Array} pts */
  const warpPts = pts => {
    const out = Float64Array.from(pts)
    for (let i = 0; i < out.length; i += 2) out[i] = warpX(out[i])
    return out
  }

  const warpedContours = placedPart.part.contours.map((/** @type {any} */ c) => ({
    ...c,
    light: warpPts(c.light),
    heavy: c.heavy === c.light ? warpPts(c.light) : warpPts(c.heavy),
  }))
  placedPart.part = { ...placedPart.part, contours: warpedContours }
  return true
}
