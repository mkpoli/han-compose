// @ts-check
// Collision-aware contextual yielding (避讓) for adjacent horizontal operands (⿰ / ⿲):
// when two neighbouring groups have healthy median clearance but a localized stroke
// protrusion (bar or sweeping diagonal) pinches or collides with the facing operand,
// retract only the protruding terminal rather than squeezing both entire operands.
import { EM_BOX, fill, groupRings, union } from './geometry.js'

const GRID_SIZE = 200
const MIN_LOCALIZED_SPREAD = 25
const MAX_PINCH_FRACTION = 0.35
const MAX_RETRACT_WIDTH_FRAC = 0.22
const MAX_RETRACT_STEM_MULT = 1.4
const MIN_INFLUENCE_WIDTH_FRAC = 0.45

/**
 * Whether `parts` are all cuts from the same native host glyph (already carrying designed spacing).
 * @param {any[]} parts
 */
function sameDesignedOrigin(parts) {
  return parts.length > 0
    && /^(learned|host|teacher) /.test(parts[0].origin ?? '')
    && parts.every(p => p.origin === parts[0].origin)
}

/**
 * Whether a placed part can safely undergo localized contour retraction.
 * @param {any} p
 */
function isYieldablePart(p) {
  if (!p || p.fixed || p.cut || p.flips?.length || !p.part?.contours?.length) return false
  const [sx0, sy0, sx1, sy1] = p.source
  const [tx0, ty0, tx1, ty1] = p.target
  return sx1 > sx0 && sy1 > sy0 && tx1 > tx0 && ty1 > ty0
}

/**
 * Median of a non-empty numeric array.
 * @param {number[]} values
 */
function medianOf(values) {
  const sorted = values.slice().sort((x, y) => x - y)
  const n = sorted.length
  return n % 2 ? sorted[(n - 1) >> 1] : (sorted[(n >> 1) - 1] + sorted[n >> 1]) / 2
}

/**
 * Smooth a 1D per-row retraction profile vertically with a triangular kernel of half-width `radius`,
 * preserving peak retraction on colliding rows while tapering smoothly into unpinched rows.
 * @param {Float64Array} raw
 * @param {number} radius
 */
function smoothProfile(raw, radius) {
  const n = raw.length
  const dilated = new Float64Array(n)
  for (let i = 0; i < n; i++) {
    let m = raw[i]
    if (i > 0 && raw[i - 1] > m) m = raw[i - 1]
    if (i + 1 < n && raw[i + 1] > m) m = raw[i + 1]
    dilated[i] = m
  }
  const out = new Float64Array(n)
  const r = Math.max(1, Math.round(radius))
  for (let i = 0; i < n; i++) {
    let acc = 0, wsum = 0
    const lo = Math.max(0, i - r), hi = Math.min(n - 1, i + r)
    for (let j = lo; j <= hi; j++) {
      const w = r + 1 - Math.abs(j - i)
      acc += dilated[j] * w
      wsum += w
    }
    out[i] = Math.max(dilated[i], acc / wsum)
  }
  return out
}

/**
 * Sample a per-row profile (indexed top-to-bottom in `EM_BOX`, where row 0 is `y = 1000`
 * and row `n - 1` is `y = 0`) at target y-coordinate `ty`.
 * @param {Float64Array} profile
 * @param {number} ty
 */
function sampleProfile(profile, ty) {
  const n = profile.length
  const [y0, y1] = [EM_BOX[1], EM_BOX[3]]
  const f = ((y1 - ty) / (y1 - y0)) * n - 0.5
  if (f <= 0) return profile[0]
  if (f >= n - 1) return profile[n - 1]
  const i = Math.floor(f), t = f - i
  return profile[i] * (1 - t) + profile[i + 1] * t
}

/** The widest a bar's serif is, in heights of the bar with it. */
const BAR_END = 1.8
/**
 * Where the end of a horizontal bar starts on `side`, in the contour's own units, or null for a contour
 * that is no bar. A bar gives way by growing shorter: its serif moves whole, as squeezing the
 * tip alone would blunt it.
 * @param {ArrayLike<number>} points
 * @param {'right' | 'left'} side
 * @param {number} sx
 * @param {number} sy
 */
function barEnd(points, side, sx, sy) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity
  for (let i = 0; i < points.length; i += 2) {
    x0 = Math.min(x0, points[i]); x1 = Math.max(x1, points[i])
    y0 = Math.min(y0, points[i + 1]); y1 = Math.max(y1, points[i + 1])
  }
  const reach = BAR_END * (y1 - y0) * sy / sx
  if (x1 - x0 < 2 * reach) return null
  return side === 'right' ? x1 - reach : x0 + reach
}

/**
 * Retract protruding points of `group` horizontally along its facing side (`side === 'right'`
 * pulls right-facing tips leftward; `side === 'left'` pushes left-facing tips rightward).
 * Preserves `heavy - light` point deltas so `balance()` keeps working without weight distortion.
 * @param {any[]} group
 * @param {'right' | 'left'} side
 * @param {Float64Array} profile
 * @param {number} stem
 */
function retractGroup(group, side, profile, stem) {
  let maxShift = 0
  for (let i = 0; i < profile.length; i++) if (profile[i] > maxShift) maxShift = profile[i]
  if (maxShift < 1) return false

  const eligible = group.filter(isYieldablePart)
  if (!eligible.length) return false

  const groupBox = union(eligible.map(p => p.target))
  const groupW = groupBox[2] - groupBox[0]
  if (!(groupW > 0)) return false

  const cap = Math.min(MAX_RETRACT_WIDTH_FRAC * groupW, MAX_RETRACT_STEM_MULT * Math.max(stem, 40))
  let changed = false

  for (const p of eligible) {
    const [sx0, sy0, sx1, sy1] = p.source
    const [tx0, ty0, tx1, ty1] = p.target
    const sx = (tx1 - tx0) / (sx1 - sx0)
    const sy = (ty1 - ty0) / (sy1 - sy0)
    const partW = tx1 - tx0
    const zoneW = Math.max(MIN_INFLUENCE_WIDTH_FRAC * partW, 2.5 * Math.min(maxShift, cap))
    const anchor = side === 'right' ? tx1 - zoneW : tx0 + zoneW

    let partChanged = false
    const newContours = p.part.contours.map((/** @type {any} */ c) => {
      const srcL = c.light
      const srcH = c.heavy
      const sameHeavy = srcH === srcL
      /** @type {Float64Array | null} */
      let outL = null
      /** @type {Float64Array | null} */
      let outH = null

      const end = barEnd(srcL, side, sx, sy)
      /** How far a point at `tx` is into the zone the drawing back is spread over, from 0 to 1. @param {number} tx */
      const into = tx => Math.min(1, Math.max(0, side === 'right'
        ? (tx - anchor) / Math.max(tx1 - anchor, 1)
        : (anchor - tx) / Math.max(anchor - tx0, 1)))
      // A bar's end moves as far as its tip would: one that stops short of the zone stays.
      let whole = 0, tip = 0
      if (end != null) {
        for (let i = 0; i < srcL.length; i += 2) {
          if (side === 'right' ? srcL[i] < end : srcL[i] > end) continue
          whole = Math.max(whole, Math.min(sampleProfile(profile, ty0 + (srcL[i + 1] - sy0) * sy), cap))
          tip = Math.max(tip, into(tx0 + (srcL[i] - sx0) * sx))
        }
        whole *= tip
        if (whole < 0.5) whole = 0
      }
      const stop = end == null ? 0 : tx0 + (end - sx0) * sx
      for (let i = 0; i < srcL.length; i += 2) {
        const tx = tx0 + (srcL[i] - sx0) * sx
        const ty = ty0 + (srcL[i + 1] - sy0) * sy
        const ending = end != null && (side === 'right' ? srcL[i] >= end : srcL[i] <= end)
        const d = Math.min(sampleProfile(profile, ty), cap)
        let by = ending ? whole : d < 0.5 ? 0 : d * into(tx)
        // The shaft gives way to the end moving into it, or the outline would fold over itself.
        if (whole && !ending) by = Math.max(by, whole - Math.abs(stop - tx))
        if (by <= 0) continue
        const deltaTx = (side === 'right' ? -1 : 1) * by
        const deltaSx = deltaTx / sx
        if (!outL) {
          outL = Float64Array.from(srcL)
          outH = sameHeavy ? outL : Float64Array.from(srcH)
        }
        outL[i] += deltaSx
        if (!sameHeavy && outH) outH[i] += deltaSx
        partChanged = true
      }
      if (!outL) return c
      return { ...c, light: outL, heavy: sameHeavy ? outL : outH }
    })

    if (partChanged) {
      let minX = Infinity, maxX = -Infinity
      for (const c of newContours) {
        for (let i = 0; i < c.light.length; i += 2) {
          if (c.light[i] < minX) minX = c.light[i]
          if (c.light[i] > maxX) maxX = c.light[i]
        }
      }
      const nextSource = p.source.slice()
      const nextTarget = p.target.slice()
      if (side === 'right' && maxX < sx1 - 1e-6 && maxX > sx0 + 1) {
        nextSource[2] = maxX
        nextTarget[2] = tx0 + (maxX - sx0) * sx
      } else if (side === 'left' && minX > sx0 + 1e-6 && minX < sx1 - 1) {
        nextSource[0] = minX
        nextTarget[0] = tx0 + (minX - sx0) * sx
      }
      p.part = { ...p.part, contours: newContours }
      p.source = nextSource
      p.target = nextTarget
      changed = true
    }
  }
  return changed
}

/**
 * Detect and locally yield protruding horizontal strokes between adjacent left (`a`) and right (`b`)
 * groups when their median clearance is healthy but a localized protrusion pinches below `least`.
 * Returns `true` if any contour was retracted.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ least?: number, stem?: number, size?: number }} [options]
 */
export function yieldFacingProtrusions(a, b, { least = 12, stem = 80, size = GRID_SIZE } = {}) {
  if (!a?.length || !b?.length) return false
  const all = [...a, ...b]
  // A short entry stroke has no length to give up: drawn in, it bends. Spacing moves its part whole.
  if (all.some(p => p.cut || p.part?.rigid) || sameDesignedOrigin(all)) return false
  if (!a.some(isYieldablePart) && !b.some(isYieldablePart)) return false

  const ringsA = groupRings(a), ringsB = groupRings(b)
  if (!ringsA.length || !ringsB.length) return false
  const ma = fill(ringsA, size, EM_BOX), mb = fill(ringsB, size, EM_BOX)

  const unit = (EM_BOX[2] - EM_BOX[0]) / size
  const lastA = new Int32Array(size).fill(-1)
  const firstB = new Int32Array(size).fill(-1)
  /** @type {number[]} */ const gaps = []
  /** @type {number[]} */ const rightEdgesA = []
  /** @type {number[]} */ const leftEdgesB = []
  let occA = 0, occB = 0, pinchRows = 0

  for (let r = 0; r < size; r++) {
    const base = r * size
    let la = -1, fb = -1
    for (let c = 0; c < size; c++) {
      if (ma[base + c]) la = c
      if (mb[base + c] && fb < 0) fb = c
    }
    lastA[r] = la
    firstB[r] = fb
    if (la >= 0) { occA++; rightEdgesA.push((la + 0.5) * unit) }
    if (fb >= 0) { occB++; leftEdgesB.push((fb + 0.5) * unit) }
    if (la >= 0 && fb >= 0) {
      const gap = (fb - la) * unit
      gaps.push(gap)
      if (gap < least) pinchRows++
    }
  }

  if (gaps.length < 5 || pinchRows === 0) return false
  const minGap = Math.min(...gaps)
  const medGap = medianOf(gaps)
  if (minGap >= least) return false
  if (medGap - minGap < MIN_LOCALIZED_SPREAD) return false
  if (pinchRows / Math.max(Math.min(occA, occB), 1) > MAX_PINCH_FRACTION) return false

  const medRightA = medianOf(rightEdgesA)
  const medLeftB = medianOf(leftEdgesB)
  const rawA = new Float64Array(size)
  const rawB = new Float64Array(size)
  const canA = a.some(isYieldablePart)
  const canB = b.some(isYieldablePart)

  for (let r = 0; r < size; r++) {
    if (lastA[r] < 0 || firstB[r] < 0) continue
    const gap = (firstB[r] - lastA[r]) * unit
    if (gap >= least) continue
    const need = least - gap + unit
    const proA = canA ? Math.max(0, (lastA[r] + 0.5) * unit - medRightA) : 0
    const proB = canB ? Math.max(0, medLeftB - (firstB[r] + 0.5) * unit) : 0
    const total = proA + proB
    if (total > 1) {
      rawA[r] = need * (proA / total)
      rawB[r] = need * (proB / total)
    } else if (canA && canB) {
      rawA[r] = need * 0.5
      rawB[r] = need * 0.5
    } else if (canA) {
      rawA[r] = need
    } else if (canB) {
      rawB[r] = need
    }
  }

  const smoothRadius = Math.max(2, Math.round((0.5 * Math.max(stem, 40)) / unit))
  const profA = smoothProfile(rawA, smoothRadius)
  const profB = smoothProfile(rawB, smoothRadius)

  const changedA = retractGroup(a, 'right', profA, stem)
  const changedB = retractGroup(b, 'left', profB, stem)
  return changedA || changedB
}
