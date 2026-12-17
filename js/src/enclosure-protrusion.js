// @ts-check
// Optical clearance adjustment for inner components with narrow edge protrusions inside enclosures.
// Empirically calibrated on 263 BMP 厂/广 glyphs in Noto Sans and Noto Serif:
// flat-top inners sit ~0.55*stem below a roof, while narrow top protrusions (申, 亠, 十, 山, 由)
// sit closer (~0.33*stem) so the wide shoulder below aligns optically with flat-top companions.
import { drawnBox, fill, groupRings, mapped, targetFor, union } from './geometry.js'

/**
 * Measure the narrow protrusion depth (in font units) and max normalized span (`0..1`)
 * along one side (`'T' | 'B' | 'L' | 'R'`) of `parts` inside `box`.
 * @param {any[]} parts
 * @param {number[]} box
 * @param {'T' | 'B' | 'L' | 'R'} side
 * @param {number} [size]
 * @returns {{ depth: number, spanFrac: number }}
 */
export function measureEdgeProtrusion(parts, box, side, size = 64) {
  const w = box[2] - box[0], h = box[3] - box[1]
  if (w <= 0 || h <= 0) return { depth: 0, spanFrac: 1 }
  const rings = groupRings(parts, 12)
  if (!rings.length) return { depth: 0, spanFrac: 1 }
  const mask = fill(rings, size, box)
  let rMin = size, rMax = -1, cMin = size, cMax = -1
  for (let r = 0; r < size; r++) {
    const off = r * size
    for (let c = 0; c < size; c++) {
      if (!mask[off + c]) continue
      if (r < rMin) rMin = r
      if (r > rMax) rMax = r
      if (c < cMin) cMin = c
      if (c > cMax) cMax = c
    }
  }
  if (rMax < rMin || cMax < cMin) return { depth: 0, spanFrac: 1 }
  const inkW = cMax - cMin + 1, inkH = rMax - rMin + 1
  const THRESH = 0.45

  if (side === 'T' || side === 'B') {
    let rows = 0, maxSpan = 0
    const start = side === 'T' ? rMin : rMax
    const step = side === 'T' ? 1 : -1
    for (let r = start; r >= rMin && r <= rMax; r += step) {
      const off = r * size
      let lo = size, hi = -1
      for (let c = cMin; c <= cMax; c++) {
        if (!mask[off + c]) continue
        if (c < lo) lo = c
        if (c > hi) hi = c
      }
      if (hi < lo) continue
      const span = (hi - lo + 1) / inkW
      if (span >= THRESH) break
      if (span > maxSpan) maxSpan = span
      rows++
    }
    return { depth: (rows / size) * h, spanFrac: rows > 0 ? maxSpan : 1 }
  }

  let cols = 0, maxSpan = 0
  const start = side === 'L' ? cMin : cMax
  const step = side === 'L' ? 1 : -1
  for (let c = start; c >= cMin && c <= cMax; c += step) {
    let lo = size, hi = -1
    for (let r = rMin; r <= rMax; r++) {
      if (!mask[r * size + c]) continue
      if (r < lo) lo = r
      if (r > hi) hi = r
    }
    if (hi < lo) continue
    const span = (hi - lo + 1) / inkH
    if (span >= THRESH) break
    if (span > maxSpan) maxSpan = span
    cols++
  }
  return { depth: (cols / size) * w, spanFrac: cols > 0 ? maxSpan : 1 }
}

/**
 * Compute optical clearance recovery (font units) for a protrusion of `depth` and `spanFrac`
 * given stroke width `stem`. Matches the 263-glyph BMP 厂/广 fit:
 * flat (`depth = 0`) -> 0; narrow protrusion -> `min(0.24 * stem, 0.28 * depth * (1 - spanFrac))`.
 * @param {number} depth
 * @param {number} spanFrac
 * @param {number} stem
 * @returns {number}
 */
export function protrusionClearanceGain(depth, spanFrac, stem) {
  if (depth <= 0 || spanFrac >= 0.45 || stem <= 0) return 0
  return Math.min(0.26 * stem, 0.36 * depth * (1 - spanFrac))
}

/**
 * Measure the ink-to-ink gap between `outer` and `inner` along `side` inside `region`.
 * Returns `Infinity` if `outer` has no ink beyond `inner` on that side.
 * @param {any[]} outer
 * @param {any[]} inner
 * @param {number[]} region
 * @param {'T' | 'B' | 'L' | 'R'} side
 * @param {number} [size]
 */
function inkGapOnSide(outer, inner, region, side, size = 96) {
  const rw = region[2] - region[0], rh = region[3] - region[1]
  if (rw <= 0 || rh <= 0) return Infinity
  const oMask = fill(groupRings(outer, 12), size, region)
  const iMask = fill(groupRings(inner, 12), size, region)
  let ir0 = size, ir1 = -1, ic0 = size, ic1 = -1
  for (let r = 0; r < size; r++) {
    const off = r * size
    for (let c = 0; c < size; c++) {
      if (!iMask[off + c]) continue
      if (r < ir0) ir0 = r
      if (r > ir1) ir1 = r
      if (c < ic0) ic0 = c
      if (c > ic1) ic1 = c
    }
  }
  if (ir1 < ir0) return Infinity
  if (side === 'T') {
    let best = -1
    for (let r = 0; r < ir0; r++) {
      const off = r * size
      for (let c = ic0; c <= ic1; c++) if (oMask[off + c]) { best = r; break }
    }
    return best < 0 ? Infinity : ((ir0 - best - 1) / size) * rh
  }
  if (side === 'B') {
    let best = size
    for (let r = ir1 + 1; r < size; r++) {
      const off = r * size
      for (let c = ic0; c <= ic1; c++) if (oMask[off + c]) { best = r; break }
      if (best < size) break
    }
    return best >= size ? Infinity : ((best - ir1 - 1) / size) * rh
  }
  if (side === 'L') {
    let best = -1
    for (let c = 0; c < ic0; c++) {
      for (let r = ir0; r <= ir1; r++) if (oMask[r * size + c]) { best = c; break }
    }
    return best < 0 ? Infinity : ((ic0 - best - 1) / size) * rw
  }
  let best = size
  for (let c = ic1 + 1; c < size; c++) {
    for (let r = ir0; r <= ir1; r++) if (oMask[r * size + c]) { best = c; break }
    if (best < size) break
  }
  return best >= size ? Infinity : ((best - ic1 - 1) / size) * rw
}

/**
 * Relax closed-side clearance in a `⿸` enclosure (`厂`, `广`) when `inner` has a narrow top
 * protrusion (like `申`, `亠`, `十`, `山`) or excessive left clearance against the sweeping spine.
 * Mutates `inner` targets in place only if the expanded placement stays collision-free.
 * @param {any} composer
 * @param {string} op
 * @param {any[]} outer
 * @param {any[]} inner
 * @param {number[]} region
 */
export function relaxEnclosureProtrusion(composer, op, outer, inner, region) {
  if (op !== '⿸' || composer.partial || !outer?.length || !inner?.length) return false
  const drawable = inner.filter(p => p?.part?.contours?.length && !p.fixed && !p.cut)
  if (drawable.length !== inner.length) return false
  const stem = composer.stem0?.[0]?.[0] ?? 70
  const innerBox = union(drawable.map(drawnBox))
  const topProt = measureEdgeProtrusion(drawable, innerBox, 'T')
  const leftProt = measureEdgeProtrusion(drawable, innerBox, 'L')

  const curTopGap = inkGapOnSide(outer, drawable, region, 'T')

  // Minimum safe ink-to-ink gaps calibrated to 263 BMP 厂/广 glyphs:
  // top: 0.30*stem (~21u); left: 0.20*stem flat (~14u), down to 0.12*stem (~9u) with left protrusion.
  const minTopGap = 0.30 * stem
  const topGain = protrusionClearanceGain(topProt.depth, topProt.spanFrac, stem)
  const liftT = Number.isFinite(curTopGap) && topGain > 0
    ? Math.max(0, Math.min(topGain, curTopGap - minTopGap))
    : 0

  const baseLeftTarget = leftProt.depth > 0 && leftProt.spanFrac < 0.45
    ? Math.max(0.12 * stem, 0.22 * stem - protrusionClearanceGain(leftProt.depth, leftProt.spanFrac, stem))
    : 0.20 * stem

  let changed = false
  if (liftT >= 2) {
    const curBox = union(drawable.map(drawnBox))
    const saved = drawable.map(p => p.target.slice())
    let applied = false
    for (const scale of [1, 0.65, 0.35]) {
      const expanded = [curBox[0], curBox[1], curBox[2], curBox[3] + liftT * scale]
      for (let i = 0; i < drawable.length; i++) {
        drawable[i].target = targetFor(drawable[i], mapped(drawnBox({ ...drawable[i], target: saved[i] }), curBox, expanded))
      }
      if (composer.collide(outer, drawable, region, 64) <= composer.C.COLLIDE
        && inkGapOnSide(outer, drawable, region, 'T') >= minTopGap - 1) {
        applied = true
        break
      }
    }
    if (!applied) for (let i = 0; i < drawable.length; i++) drawable[i].target = saved[i]
    else changed = true
  }

  // Re-measure left gap after any upward lift (a sloped spine narrows the left gap as inner rises).
  const curLeftGap = inkGapOnSide(outer, drawable, region, 'L')
  const pullL = Number.isFinite(curLeftGap) && curLeftGap > baseLeftTarget + 2
    ? Math.min(0.32 * stem, curLeftGap - baseLeftTarget)
    : 0

  if (pullL >= 2) {
    const curBox = union(drawable.map(drawnBox))
    const saved = drawable.map(p => p.target.slice())
    let applied = false
    for (const scale of [1, 0.65, 0.35]) {
      const expanded = [curBox[0] - pullL * scale, curBox[1], curBox[2], curBox[3]]
      for (let i = 0; i < drawable.length; i++) {
        drawable[i].target = targetFor(drawable[i], mapped(drawnBox({ ...drawable[i], target: saved[i] }), curBox, expanded))
      }
      if (composer.collide(outer, drawable, region, 64) <= composer.C.COLLIDE
        && inkGapOnSide(outer, drawable, region, 'L') >= baseLeftTarget - 1
        && (!Number.isFinite(curTopGap) || inkGapOnSide(outer, drawable, region, 'T') >= minTopGap - 1)) {
        applied = true
        break
      }
    }
    if (!applied) for (let i = 0; i < drawable.length; i++) drawable[i].target = saved[i]
    else changed = true
  }

  return changed
}
