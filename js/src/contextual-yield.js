// @ts-check
// Collision-aware contextual yielding (避讓) for adjacent horizontal (⿰ / ⿲) and vertical
// (⿱ / ⿳) operands: when two neighbouring groups have healthy median clearance but a
// localized stroke protrusion pinches or collides with the facing operand, retract only the
// protruding terminal rather than squeezing both entire operands.
import { EM_BOX, fill, groupRings, union } from './geometry.js'

const GRID_SIZE = 200
const MIN_LOCALIZED_SPREAD = 25
const MAX_PINCH_FRACTION = 0.35
const MAX_RETRACT_SPAN_FRAC = 0.22
const MAX_RETRACT_STEM_MULT = 1.4
const MIN_INFLUENCE_SPAN_FRAC = 0.45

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
 * Dilate by 1 bin (so exact stroke boundary vertices receive full retraction) and smooth a 1D
 * retraction profile with a triangular kernel of half-width `radius`, preserving peak retraction
 * on colliding lines while tapering smoothly into unpinched lines.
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
 * Sample a 1D profile at coordinate `coord`:
 * - `axis === 0`: per-row profile indexed top-to-bottom (`y = 1000` -> 0, `y = 0` -> n-1)
 * - `axis === 1`: per-column profile indexed left-to-right (`x = 0` -> 0, `x = 1000` -> n-1)
 * @param {Float64Array} profile
 * @param {number} coord
 * @param {0 | 1} axis
 */
function sampleProfile(profile, coord, axis) {
  const n = profile.length
  const f = axis === 0
    ? ((EM_BOX[3] - coord) / (EM_BOX[3] - EM_BOX[1])) * n - 0.5
    : ((coord - EM_BOX[0]) / (EM_BOX[2] - EM_BOX[0])) * n - 0.5
  if (f <= 0) return profile[0]
  if (f >= n - 1) return profile[n - 1]
  const i = Math.floor(f), t = f - i
  return profile[i] * (1 - t) + profile[i + 1] * t
}

/**
 * Retract protruding points of `group` along its facing side:
 * - `'right'` (axis 0, left group): pull right-facing tips leftward (`-x`)
 * - `'left'` (axis 0, right group): push left-facing tips rightward (`+x`)
 * - `'bottom'` (axis 1, top group): lift bottom-facing tips upward (`+y`)
 * - `'top'` (axis 1, bottom group): lower top-facing tips downward (`-y`)
 * Preserves `heavy - light` point deltas so `balance()` keeps working without weight distortion.
 * @param {any[]} group
 * @param {'right' | 'left' | 'bottom' | 'top'} side
 * @param {Float64Array} profile
 * @param {number} stem
 */
function retractGroup(group, side, profile, stem) {
  let maxShift = 0
  for (let i = 0; i < profile.length; i++) if (profile[i] > maxShift) maxShift = profile[i]
  if (maxShift < 1) return false

  const eligible = group.filter(isYieldablePart)
  if (!eligible.length) return false

  /** @type {0 | 1} */
  const axis = side === 'right' || side === 'left' ? 0 : 1
  const highEdge = side === 'right' || side === 'top'
  const sign = highEdge ? -1 : 1

  const groupBox = union(eligible.map(p => p.target))
  const groupSpan = groupBox[axis + 2] - groupBox[axis]
  if (!(groupSpan > 0)) return false

  const cap = Math.min(MAX_RETRACT_SPAN_FRAC * groupSpan, MAX_RETRACT_STEM_MULT * Math.max(stem, 40))
  let changed = false

  for (const p of eligible) {
    const [sx0, sy0, sx1, sy1] = p.source
    const [tx0, ty0, tx1, ty1] = p.target
    const sx = (tx1 - tx0) / (sx1 - sx0)
    const sy = (ty1 - ty0) / (sy1 - sy0)
    const scale = axis === 0 ? sx : sy
    const tLo = axis === 0 ? tx0 : ty0
    const tHi = axis === 0 ? tx1 : ty1
    const sLo = axis === 0 ? sx0 : sy0
    const sHi = axis === 0 ? sx1 : sy1
    const partSpan = tHi - tLo
    const zoneSpan = Math.max(MIN_INFLUENCE_SPAN_FRAC * partSpan, 2.5 * Math.min(maxShift, cap))
    const anchor = highEdge ? tHi - zoneSpan : tLo + zoneSpan

    let partChanged = false
    const newContours = p.part.contours.map((/** @type {any} */ c) => {
      const srcL = c.light
      const srcH = c.heavy
      const sameHeavy = srcH === srcL
      /** @type {Float64Array | null} */
      let outL = null
      /** @type {Float64Array | null} */
      let outH = null

      for (let i = 0; i < srcL.length; i += 2) {
        const tx = tx0 + (srcL[i] - sx0) * sx
        const ty = ty0 + (srcL[i + 1] - sy0) * sy
        const d = Math.min(sampleProfile(profile, axis === 0 ? ty : tx, axis), cap)
        if (d < 0.5) continue
        const coord = axis === 0 ? tx : ty
        const frac = highEdge
          ? (coord - anchor) / Math.max(tHi - anchor, 1)
          : (anchor - coord) / Math.max(anchor - tLo, 1)
        if (frac <= 0) continue
        const deltaSrc = (sign * d * Math.min(frac, 1)) / scale
        if (!outL) {
          outL = Float64Array.from(srcL)
          outH = sameHeavy ? outL : Float64Array.from(srcH)
        }
        outL[i + axis] += deltaSrc
        if (!sameHeavy && outH) outH[i + axis] += deltaSrc
        partChanged = true
      }
      if (!outL) return c
      return { ...c, light: outL, heavy: sameHeavy ? outL : outH }
    })

    if (partChanged) {
      let minC = Infinity, maxC = -Infinity
      for (const c of newContours) {
        for (let i = axis; i < c.light.length; i += 2) {
          if (c.light[i] < minC) minC = c.light[i]
          if (c.light[i] > maxC) maxC = c.light[i]
        }
      }
      const nextSource = p.source.slice()
      const nextTarget = p.target.slice()
      if (highEdge && maxC < sHi - 1e-6 && maxC > sLo + 1) {
        nextSource[axis + 2] = maxC
        nextTarget[axis + 2] = tLo + (maxC - sLo) * scale
      } else if (!highEdge && minC > sLo + 1e-6 && minC < sHi - 1) {
        nextSource[axis] = minC
        nextTarget[axis] = tLo + (minC - sLo) * scale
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
 * Detect and locally yield protruding strokes between adjacent groups `a` (left or top) and `b`
 * (right or bottom) along `axis` (`0` for horizontal `⿰`/`⿲`, `1` for vertical `⿱`/`⿳`)
 * when their median clearance is healthy but a localized protrusion pinches below `least`.
 * Returns `true` if any contour was retracted.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ axis?: 0 | 1, least?: number, stem?: number, size?: number }} [options]
 */
export function yieldFacingProtrusions(a, b, { axis = 0, least = 12, stem = 80, size = GRID_SIZE } = {}) {
  if (!a?.length || !b?.length) return false
  const all = [...a, ...b]
  if (all.some(p => p.cut) || sameDesignedOrigin(all)) return false
  if (!a.some(isYieldablePart) && !b.some(isYieldablePart)) return false

  const ringsA = groupRings(a), ringsB = groupRings(b)
  if (!ringsA.length || !ringsB.length) return false
  const ma = fill(ringsA, size, EM_BOX), mb = fill(ringsB, size, EM_BOX)

  const unit = (EM_BOX[2] - EM_BOX[0]) / size
  const lastA = new Int32Array(size).fill(-1)
  const firstB = new Int32Array(size).fill(-1)
  /** @type {number[]} */ const gaps = []
  /** @type {number[]} */ const edgesA = []
  /** @type {number[]} */ const edgesB = []
  let occA = 0, occB = 0, pinchLines = 0

  for (let line = 0; line < size; line++) {
    let la = -1, fb = -1
    for (let k = 0; k < size; k++) {
      const idx = axis === 0 ? line * size + k : k * size + line
      if (ma[idx]) la = k
      if (mb[idx] && fb < 0) fb = k
    }
    lastA[line] = la
    firstB[line] = fb
    if (la >= 0) { occA++; edgesA.push((la + 0.5) * unit) }
    if (fb >= 0) { occB++; edgesB.push((fb + 0.5) * unit) }
    if (la >= 0 && fb >= 0) {
      const gap = (fb - la) * unit
      gaps.push(gap)
      if (gap < least) pinchLines++
    }
  }

  if (gaps.length < 5 || pinchLines === 0) return false
  const minGap = Math.min(...gaps)
  const medGap = medianOf(gaps)
  if (minGap >= least) return false
  if (medGap - minGap < MIN_LOCALIZED_SPREAD) return false
  if (pinchLines / Math.max(Math.min(occA, occB), 1) > MAX_PINCH_FRACTION) return false

  const medEdgeA = medianOf(edgesA)
  const medEdgeB = medianOf(edgesB)
  const rawA = new Float64Array(size)
  const rawB = new Float64Array(size)
  const canA = a.some(isYieldablePart)
  const canB = b.some(isYieldablePart)

  for (let line = 0; line < size; line++) {
    if (lastA[line] < 0 || firstB[line] < 0) continue
    const gap = (firstB[line] - lastA[line]) * unit
    if (gap >= least) continue
    const need = least - gap + unit
    const proA = canA ? Math.max(0, (lastA[line] + 0.5) * unit - medEdgeA) : 0
    const proB = canB ? Math.max(0, medEdgeB - (firstB[line] + 0.5) * unit) : 0
    const total = proA + proB
    if (total > 1) {
      rawA[line] = need * (proA / total)
      rawB[line] = need * (proB / total)
    } else if (canA && canB) {
      rawA[line] = need * 0.5
      rawB[line] = need * 0.5
    } else if (canA) {
      rawA[line] = need
    } else if (canB) {
      rawB[line] = need
    }
  }

  const smoothRadius = Math.max(2, Math.round((0.5 * Math.max(stem, 40)) / unit))
  const profA = smoothProfile(rawA, smoothRadius)
  const profB = smoothProfile(rawB, smoothRadius)

  const changedA = retractGroup(a, axis === 0 ? 'right' : 'bottom', profA, stem)
  const changedB = retractGroup(b, axis === 0 ? 'left' : 'top', profB, stem)
  return changedA || changedB
}
