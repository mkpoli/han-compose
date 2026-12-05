// @ts-check
// Rigid arch/pocket nesting for vertical stacks (⿱ / ⿳):
// when the top operand has a concave bottom arch (such as 龹, 大, 人, 𠆢, 八, 父, 其),
// tuck the bottom operand rigidly into the open cavity (optional modest horizontal
// narrowing + upward lift, zero contour warping) instead of letting space() push them apart.
import { EM_BOX, fill, groupRings, union } from './geometry.js'

const GRID_SIZE = 160
const SCALES = [1.0, 0.94, 0.88, 0.82, 0.76, 0.70, 0.64]
const MAX_VERTICAL_EXPAND = 1.18

/**
 * Whether `parts` are all cuts from the same native host glyph.
 * @param {any[]} parts
 */
function sameDesignedOrigin(parts) {
  return parts.length > 0
    && /^(learned|host|teacher) /.test(parts[0].origin ?? '')
    && parts.every(p => p.origin === parts[0].origin)
}

/**
 * Whether a placed part can safely undergo rigid target-box repositioning.
 * @param {any} p
 */
function isMovablePart(p) {
  if (!p || p.fixed || p.cut || p.flips?.length) return false
  const [tx0, ty0, tx1, ty1] = p.target
  return tx1 > tx0 && ty1 > ty0
}

/**
 * Detect a concave bottom arch on `a` (top group) and rigidly nest `b` (bottom group) inside it
 * without warping any contour. Returns `true` if `b` (and `[a, b]` vertical span) was repositioned.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ least?: number, stem?: number, size?: number }} [options]
 */
export function nestUnderArch(a, b, { least = 12, stem = 80, size = GRID_SIZE } = {}) {
  if (!a?.length || !b?.length) return false
  const all = [...a, ...b]
  if (all.some(p => p.cut) || sameDesignedOrigin(all)) return false
  if (!b.every(isMovablePart) || !a.every(isMovablePart)) return false

  const ringsA = groupRings(a), ringsB = groupRings(b)
  if (!ringsA.length || !ringsB.length) return false
  const ma = fill(ringsA, size, EM_BOX), mb = fill(ringsB, size, EM_BOX)

  const unit = (EM_BOX[2] - EM_BOX[0]) / size
  const lastA = new Int32Array(size).fill(-1)
  const firstB = new Int32Array(size).fill(-1)
  let cMin = size, cMax = -1

  for (let col = 0; col < size; col++) {
    let la = -1, fb = -1
    for (let row = 0; row < size; row++) {
      const idx = row * size + col
      if (ma[idx]) la = row
      if (mb[idx] && fb < 0) fb = row
    }
    lastA[col] = la
    firstB[col] = fb
    if (la >= 0) {
      if (col < cMin) cMin = col
      if (col > cMax) cMax = col
    }
  }

  const span = cMax - cMin + 1
  if (span < 12) return false

  // Split top operand's horizontal span into left 30%, center 40%, right 30%.
  const cL = cMin + Math.floor(0.30 * span)
  const cR = cMax - Math.floor(0.30 * span)
  if (cR <= cL + 2) return false

  let leftLeg = -1, rightLeg = -1, midCeiling = -1
  for (let c = cMin; c <= cL; c++) if (lastA[c] > leftLeg) leftLeg = lastA[c]
  for (let c = cR; c <= cMax; c++) if (lastA[c] > rightLeg) rightLeg = lastA[c]
  for (let c = cL + 1; c < cR; c++) if (lastA[c] > midCeiling) midCeiling = lastA[c]

  if (leftLeg < 0 || rightLeg < 0 || midCeiling < 0) return false
  const archDepth = (Math.min(leftLeg, rightLeg) - midCeiling) * unit
  if (archDepth < Math.max(55, 0.7 * stem)) return false

  const archCx = EM_BOX[0] + ((cMin + cMax + 1) / 2) * unit
  const targetGap = Math.max(least, 18)

  /**
   * Maximum collision-free upward shift of `b` (in font units) when `b` is scaled horizontally
   * by `sx` about `archCx`.
   * @param {number} sx
   */
  const maxLiftFor = sx => {
    let minGap = Infinity
    let shared = 0
    for (let c = 0; c < size; c++) {
      if (firstB[c] < 0) continue
      const x = EM_BOX[0] + (c + 0.5) * unit
      const nx = archCx + (x - archCx) * sx
      const nc = Math.max(0, Math.min(size - 1, Math.round((nx - EM_BOX[0]) / unit - 0.5)))
      // Check immediate neighbours to prevent 1-pixel diagonal grazing.
      let la = lastA[nc]
      if (nc > 0 && lastA[nc - 1] > la) la = lastA[nc - 1]
      if (nc + 1 < size && lastA[nc + 1] > la) la = lastA[nc + 1]
      if (la < 0) continue
      shared++
      const gap = (firstB[c] - la) * unit - targetGap
      if (gap < minGap) minGap = gap
    }
    return shared >= 3 && Number.isFinite(minGap) ? minGap : -Infinity
  }

  const boxA = union(a.map(p => p.target))
  const boxB = union(b.map(p => p.target))
  const widthA = boxA[2] - boxA[0]
  const widthB = boxB[2] - boxB[0]
  if (!(widthA > 0 && widthB > 0)) return false

  const baseLift = maxLiftFor(1.0)
  let bestSx = 1.0
  let bestLift = Math.min(baseLift, archDepth * 0.90)

  if (baseLift < 0) {
    // Only narrow b to resolve a real collision when b is an inner-width component (not a full-width base).
    if (widthB <= 0.85 * widthA) {
      for (const sx of SCALES) {
        if (sx === 1.0) continue
        const rawLift = maxLiftFor(sx)
        if (Number.isFinite(rawLift) && rawLift >= 0) {
          bestSx = sx
          bestLift = Math.min(rawLift, archDepth * 0.90)
          break
        }
      }
    }
    if (bestLift < 0) return false
  } else {
    // Already clear at full width: allow a clean rigid upward tuck without narrowing b.
    if (bestLift < 20) return false
  }

  const origBottom = Math.min(boxA[1], boxB[1])
  const origTop = Math.max(boxA[3], boxB[3])
  const origH = origTop - origBottom
  if (!(origH > 0)) return false

  // 1. Rigidly narrow b around archCx (if bestSx < 1) and lift b upward by bestLift.
  for (const p of b) {
    const [x0, y0, x1, y1] = p.target
    p.target = [
      archCx + (x0 - archCx) * bestSx,
      y0 + bestLift,
      archCx + (x1 - archCx) * bestSx,
      y1 + bestLift,
    ]
  }

  // 2. If lifting b shortened the combined vertical span, expand [a, b] uniformly back toward
  // [origBottom, origTop] (capped at MAX_VERTICAL_EXPAND) so both stay full-height and seated.
  if (bestLift > 0) {
    const newBottom = Math.min(boxA[1], boxB[1] + bestLift)
    const newTop = Math.max(boxA[3], boxB[3] + bestLift)
    const newH = newTop - newBottom
    if (newH > 0 && newH < origH) {
      const expand = Math.min(MAX_VERTICAL_EXPAND, origH / newH)
      const targetBottom = origTop - newH * expand
      for (const p of all) {
        const [x0, y0, x1, y1] = p.target
        p.target = [
          x0,
          targetBottom + (y0 - newBottom) * expand,
          x1,
          targetBottom + (y1 - newBottom) * expand,
        ]
      }
    }
  }

  return true
}
