// @ts-check
// Interlock-preserving vertical spacing for learned concave-top stacks (such as 券, 眷, 卷, 春,
// 奏, 秦, 分, 豢, 奉, 全, 奈): when the learned layout already tucks the bottom operand deep inside
// the top operand's vertical span (`boxB[3] - boxA[1] >= threshold`), preserve that interlock
// instead of letting 1D column facing() + apart() push them apart. If the bottom operand's first
// stroke is a wide top horizontal bar flanked by the top operand's arch legs (like 天 in 奏 or
// 王 in 全), shrink that top bar to fit the arch opening (similar to fitUnderCover for 宀/冖),
// then resolve any remaining 2D ink weld via minimal rigid movement of `b`.
import { EM_BOX, fill, groupRings, pointsBox, union } from './geometry.js'

const GRID_SIZE = 128
const COLLISION_TOL = 0.015
const DOWN_SHIFTS = [0, -10, -20, -30, -45, -60, -80]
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
 * Shrink a T/丁-style topmost horizontal bar on `b` (first stroke in the top 30% of `b`) when
 * `a`'s arch legs flank it on both sides and crowd or collide with its ends, mirroring
 * `fitUnderCover`'s bar-shrinking for `宀`/`冖`. Preserves `heavy - light` point deltas without
 * mutating cached glyph contours.
 * @param {Uint8Array} maskA
 * @param {any[]} b
 * @param {{ stem?: number, size?: number }} [options]
 */
export function shrinkTopBarUnderArch(maskA, b, { stem = 80, size = GRID_SIZE } = {}) {
  if (!b?.length || !b.every(isMovablePart)) return false
  const boxB = union(b.map(p => p.target))
  const widthB = boxB[2] - boxB[0]
  const heightB = boxB[3] - boxB[1]
  if (!(widthB > 0 && heightB > 0)) return false

  const unitX = (EM_BOX[2] - EM_BOX[0]) / size
  const unitY = (EM_BOX[3] - EM_BOX[1]) / size
  const margin = Math.max(8, 0.12 * Math.max(stem, 40))
  let changed = false

  for (const p of b) {
    if (!p.part?.contours?.length) continue
    const [sx0, sy0, sx1, sy1] = p.source
    const [tx0, ty0, tx1, ty1] = p.target
    if (!(sx1 > sx0 && sy1 > sy0)) continue
    const sx = (tx1 - tx0) / (sx1 - sx0)
    const sy = (ty1 - ty0) / (sy1 - sy0)

    /** @type {{ index: number, x0: number, y0: number, x1: number, y1: number, w: number } | null} */
    let best = null
    for (let idx = 0; idx < p.part.contours.length; idx++) {
      const c = p.part.contours[idx]
      const [cx0, cy0, cx1, cy1] = pointsBox(c.light)
      const x0 = tx0 + (cx0 - sx0) * sx
      const y0 = ty0 + (cy0 - sy0) * sy
      const x1 = tx0 + (cx1 - sx0) * sx
      const y1 = ty0 + (cy1 - sy0) * sy
      const w = x1 - x0, h = y1 - y0
      if (w < 0.45 * widthB || h > 0.24 * widthB || y1 < boxB[3] - 0.30 * heightB) continue
      if (!best || w > best.w) best = { index: idx, x0, y0, x1, y1, w }
    }
    if (!best) continue

    // Find the inner opening [leftWall, rightWall] of `a` flanking this bar's vertical midpoint
    // (diagonal arch legs flare outward downward, so sampling at the midpoint avoids over-pinching).
    const rowTop = Math.max(0, Math.floor((EM_BOX[3] - best.y1) / unitY))
    const rowBot = Math.min(size - 1, Math.ceil((EM_BOX[3] - best.y0) / unitY))
    const midRow = Math.round((rowTop + rowBot) / 2)
    const barCx = (best.x0 + best.x1) / 2
    const midCol = Math.max(0, Math.min(size - 1, Math.round((barCx - EM_BOX[0]) / unitX - 0.5)))

    let leftWallCol = -1
    let rightWallCol = size
    const base = midRow * size
    for (let c = midCol; c >= 0; c--) {
      if (maskA[base + c]) { leftWallCol = c; break }
    }
    for (let c = midCol; c < size; c++) {
      if (maskA[base + c]) { rightWallCol = c; break }
    }
    const leftWall = leftWallCol >= 0 ? EM_BOX[0] + (leftWallCol + 1) * unitX : -Infinity
    const rightWall = rightWallCol < size ? EM_BOX[0] + rightWallCol * unitX : Infinity
    if (!Number.isFinite(leftWall) && !Number.isFinite(rightWall)) continue
    if (Number.isFinite(leftWall) && Number.isFinite(rightWall) && rightWall <= leftWall + 2 * margin) continue

    // Clamp each side independently so an already-clear end stays anchored (e.g. 券's 刀 only
    // retracts on the left while keeping its right hook corner intact).
    let newX0 = Number.isFinite(leftWall) ? Math.max(best.x0, leftWall + margin) : best.x0
    let newX1 = Number.isFinite(rightWall) ? Math.min(best.x1, rightWall - margin) : best.x1
    const shrinkL = newX0 - best.x0
    const shrinkR = best.x1 - newX1
    if (shrinkL + shrinkR < 8) continue

    const minW = 0.58 * best.w
    if (newX1 - newX0 < minW) {
      const deficit = minW - (newX1 - newX0)
      const total = shrinkL + shrinkR
      newX0 -= deficit * (shrinkL / total)
      newX1 += deficit * (shrinkR / total)
    }
    if (newX1 - newX0 >= best.w - 4) continue

    const orig = p.part.contours[best.index]
    const outL = Float64Array.from(orig.light)
    const sameHeavy = orig.heavy === orig.light
    const outH = sameHeavy ? outL : Float64Array.from(orig.heavy)
    const [bx0, , bx1] = pointsBox(orig.light)
    const bSpan = bx1 - bx0
    if (!(bSpan > 0)) continue
    const nextBx0 = bx0 + (newX0 - best.x0) / sx
    const nextBx1 = bx1 + (newX1 - best.x1) / sx
    const nextSpan = nextBx1 - nextBx0

    for (let i = 0; i < outL.length; i += 2) {
      const t = (orig.light[i] - bx0) / bSpan
      const nextX = nextBx0 + t * nextSpan
      const delta = nextX - orig.light[i]
      outL[i] = nextX
      if (!sameHeavy) outH[i] = orig.heavy[i] + delta
    }

    const newContours = p.part.contours.slice()
    newContours[best.index] = { ...orig, light: outL, heavy: outH }
    p.part = { ...p.part, contours: newContours }
    changed = true
  }

  return changed
}

/**
 * Resolve collisions on an interlocked vertical pair:
 * 1. If `b` has a T/丁-style topmost horizontal bar flanked by `a`'s arch legs, shrink that bar
 *    to fit the arch opening (without moving or squishing the rest of `b`).
 * 2. If 2D rasterized ink still welds past `COLLISION_TOL`, apply the minimum rigid downward
 *    shift or bounded narrowing (`sx >= 0.88` around `b`'s own horizontal centre) to `b`.
 * Never mutates `a`. Returns `true` if `b` was adjusted.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ tol?: number, stem?: number, size?: number }} [options]
 */
export function resolveInterlockCollision(a, b, { tol = COLLISION_TOL, stem = 80, size = GRID_SIZE } = {}) {
  if (!a?.length || !b?.length || !b.every(isMovablePart)) return false
  const ringsA = groupRings(a)
  if (!ringsA.length) return false
  const maskA = fill(ringsA, size, EM_BOX)

  const shrunkBar = shrinkTopBarUnderArch(maskA, b, { stem, size })

  const baseOverlap = overlapFraction(maskA, b, size)
  if (baseOverlap <= tol) return shrunkBar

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
      if (sx < 1.0 && dy < -45) continue
      applyCandidate(sx, dy)
      const ov = overlapFraction(maskA, b, size)
      const clears = ov <= tol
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

  for (let i = 0; i < b.length; i++) b[i].target = origTargets[i]
  return shrunkBar
}
