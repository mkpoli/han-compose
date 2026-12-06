// @ts-check
// Interlock-preserving vertical spacing for learned concave-top stacks (such as 券, 眷, 卷, 春,
// 奏, 秦, 分, 豢, 碁): when the learned layout already tucks the bottom operand deep inside the
// top operand's vertical span (`boxB[3] - boxA[1] >= facingY + stem`), preserve that interlock
// instead of letting 1D column facing() + apart() push them apart, and resolve only genuine 2D
// ink collisions by minimally moving/narrowing the bottom operand rigidly around its own centre.
import { EM_BOX, fill, groupRings, union } from './geometry.js'

const GRID_SIZE = 128
const COLLISION_TOL = 0.045
const DOWN_SHIFTS = [0, -15, -30, -45, -60, -80]
const NARROW_SCALES = [1.0, 0.94, 0.90, 0.88]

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
 * Fraction of `b`'s rasterized ink overlapping `a`'s mask `maskA`.
 * @param {Uint8Array} maskA
 * @param {any[]} b
 * @param {number} size
 */
function overlapFraction(maskA, b, size) {
  const ringsB = groupRings(b)
  if (!ringsB.length) return 0
  const maskB = fill(ringsB, size, EM_BOX)
  let both = 0, total = 0
  for (let i = 0; i < maskB.length; i++) {
    if (maskB[i]) {
      total++
      if (maskA[i]) both++
    }
  }
  return both / Math.max(total, 1)
}

/**
 * Whether vertical pair `(a, b)` carries a learned interlock deep enough that 1D column spacing
 * (`facing` + `apart`) should yield to interlock preservation.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ facingY?: number, stem?: number }} [options]
 */
export function isInterlockedVerticalPair(a, b, { facingY = 20, stem = 80 } = {}) {
  if (!a?.length || !b?.length) return false
  if (a.some(p => p.cut) || b.some(p => p.cut)) return false
  const boxA = union(a.map(p => p.target))
  const boxB = union(b.map(p => p.target))
  const interlock = boxB[3] - boxA[1]
  return interlock >= Math.max(95, 1.2 * Math.max(stem, 40), facingY * 1.5)
}

/**
 * Resolve only genuine 2D ink welds (`overlap > COLLISION_TOL`) on an interlocked vertical pair
 * by applying the minimum rigid downward shift or bounded narrowing (`sx >= 0.88` around `b`'s
 * own horizontal centre) to `b`. Never mutates `a` and never warps any contour.
 * Returns `true` if `b` was adjusted.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ tol?: number, size?: number }} [options]
 */
export function resolveInterlockCollision(a, b, { tol = COLLISION_TOL, size = GRID_SIZE } = {}) {
  if (!a?.length || !b?.length || !b.every(isMovablePart)) return false
  const ringsA = groupRings(a)
  if (!ringsA.length) return false
  const maskA = fill(ringsA, size, EM_BOX)

  const baseOverlap = overlapFraction(maskA, b, size)
  if (baseOverlap <= tol) return false

  const origTargets = b.map(p => p.target.slice())
  const boxB = union(origTargets)
  const bCx = (boxB[0] + boxB[2]) / 2

  /** @param {number} sx @param {number} dy */
  const applyCandidate = (sx, dy) => {
    for (let i = 0; i < b.length; i++) {
      const [x0, y0, x1, y1] = origTargets[i]
      b[i].target = [
        bCx + (x0 - bCx) * sx,
        y0 + dy,
        bCx + (x1 - bCx) * sx,
        y1 + dy,
      ]
    }
  }

  let best = { sx: 1.0, dy: 0, overlap: baseOverlap, cost: Infinity, clears: false }

  for (const sx of NARROW_SCALES) {
    for (const dy of DOWN_SHIFTS) {
      if (sx === 1.0 && dy === 0) continue
      // Only combine narrowing with moderate downward shifts.
      if (sx < 1.0 && dy < -45) continue
      applyCandidate(sx, dy)
      const ov = overlapFraction(maskA, b, size)
      const clears = ov <= tol
      // Prefer candidates that clear the weld; among them minimize rigid movement & narrowing.
      const cost = Math.abs(dy) + 500 * (1 - sx)
      const better = (clears && !best.clears)
        || (clears && best.clears && cost < best.cost)
        || (!clears && !best.clears && ov < best.overlap - 0.005)
      if (better) best = { sx, dy, overlap: ov, cost, clears }
    }
  }

  if (best.overlap < baseOverlap - 0.005) {
    applyCandidate(best.sx, best.dy)
    return true
  }

  // Restore original targets if no candidate meaningfully reduced the weld.
  for (let i = 0; i < b.length; i++) b[i].target = origTargets[i]
  return false
}
