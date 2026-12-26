// @ts-check
// Parameterized composition for Bai-style extended IDS modifiers on overlay (⿻[...]) and
// enclosures (⿴[k], ⿵[k], ⿶[k], ⿷[k], ⿼[k]).
// Reference: NightFurySL2001, （白式）IDS 延展语法导论, <https://nightfurysl2001.github.io/bai-ids/>, §6.
import {
  EM_BOX,
  derived,
  drawnBox,
  drawnContours,
  fill,
  groupRings,
  grown,
  mapped,
  placed,
  pointsBox,
  pyRound,
  scaleOf,
  union,
} from './geometry.js'

const SLICE_RE = /^(-?\d+)?:(-?\d+)?$/
const MATRIX_ROW_RE = /^[x._abcdlr]*$/
const INDEX_RE = /^\d+$/
const SEGMENT_INDEX = { a: 0, b: 1, c: 2, d: 3 }

/**
 * @typedef {{ kind: 'slice', start: number | null, end: number | null }} SliceSpec
 * @typedef {{ kind: 'matrix', rows: string[] }} MatrixSpec
 * @typedef {SliceSpec | MatrixSpec} OverlayHalf
 * @typedef {{ front: OverlayHalf, back: OverlayHalf | null }} OverlayModifier
 * @typedef {{ x0: number, x1: number, cx: number, y0: number, y1: number, cy: number }} Band
 */

/**
 * Parse one side (front or back) of a `⿻[...]` modifier.
 * @param {string} raw
 * @returns {OverlayHalf | null}
 */
function parseOverlayHalf(raw) {
  if (!raw) return null
  const slice = SLICE_RE.exec(raw)
  if (slice) {
    return {
      kind: 'slice',
      start: slice[1] !== undefined ? Number(slice[1]) : null,
      end: slice[2] !== undefined ? Number(slice[2]) : null,
    }
  }
  const rows = raw.split(',')
  if (!rows.every(row => MATRIX_ROW_RE.test(row))) return null
  return { kind: 'matrix', rows }
}

/**
 * Parse a `⿻[...]` modifier string (`1:`, `:-1`, `1:-1`, `x_,x_`, `1:|b`, etc.).
 * @param {string | undefined | null} note
 * @returns {OverlayModifier | null}
 */
export function parseOverlayModifier(note) {
  if (!note) return null
  const halves = note.split('|')
  if (halves.length > 2) return null
  const front = parseOverlayHalf(halves[0])
  if (!front) return null
  if (halves.length === 1) return { front, back: null }
  const back = parseOverlayHalf(halves[1])
  if (!back) return null
  return { front, back }
}

/**
 * Whether a parsed `⿻[...]` modifier is equivalent to an unconstrained default overlay (`[:]` or `[x]`).
 * Explicit multi-row/multi-column matrices such as `[xx,xx]` or `[,]` stay parameterized so they are
 * not replaced by an unrelated unparameterized host cut.
 * @param {OverlayModifier | null} parsed
 */
export function isTrivialOverlayModifier(parsed) {
  if (!parsed || parsed.back) return false
  if (parsed.front.kind === 'slice') return parsed.front.start === null && parsed.front.end === null
  return parsed.front.rows.length === 1 && parsed.front.rows[0] === 'x'
}

/**
 * Parse an enclosure pocket index (`0`, `1`, `2`, ...) for `⿴[k]`, `⿵[k]`, `⿶[k]`, `⿷[k]`, `⿼[k]`.
 * @param {string | undefined | null} note
 * @returns {number | null}
 */
export function parseEnclosureIndex(note) {
  if (!note || !INDEX_RE.test(note)) return null
  return Number(note)
}

/** @param {string} ch */
const isCrossCell = ch => ch === 'x' || ch === 'a' || ch === 'b' || ch === 'c' || ch === 'd'

/**
 * Union of drawn bounding boxes for a group of placed parts.
 * @param {any[]} parts
 * @param {number[]} fallback
 * @returns {number[]}
 */
function groupBox(parts, fallback) {
  const boxes = parts.filter(p => p?.part?.contours?.length).map(drawnBox)
  return boxes.length ? union(boxes) : fallback.slice()
}

/**
 * Rasterize `parts` into `box` and return the mask + ink extents in grid coordinates.
 * @param {any[]} parts
 * @param {number[]} box
 * @param {number} size
 */
function rasterInfo(parts, box, size) {
  const rings = groupRings(parts, 24)
  if (!rings.length) return null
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
  if (rMax < 0) return null
  return { mask, rMin, rMax, cMin, cMax }
}

/**
 * Detect horizontal bars in `parts`, ordered top to bottom (decreasing y in font coordinates).
 * @param {any[]} parts
 * @param {number[]} box
 * @param {number} [size]
 * @param {boolean} [fallback] When true (default), return a single full-extent band if no horizontal bars qualify.
 * @returns {Band[]}
 */
export function findHorizontals(parts, box, size = 64, fallback = true) {
  const info = rasterInfo(parts, box, size)
  if (!info) return []
  const { mask, rMin, rMax, cMin, cMax } = info
  const w = box[2] - box[0], h = box[3] - box[1]
  const inkW = cMax - cMin + 1
  const threshold = Math.max(4, Math.floor(inkW * 0.32))
  /** @type {{ r: number, c0: number, c1: number }[]} */
  const qualifying = []
  for (let r = rMin; r <= rMax; r++) {
    const off = r * size
    let bestLen = 0, bestC0 = cMin, bestC1 = cMin
    let curLen = 0, curC0 = cMin
    for (let c = cMin; c <= cMax + 1; c++) {
      if (c <= cMax && mask[off + c]) {
        if (curLen === 0) curC0 = c
        curLen++
      } else if (curLen > 0) {
        if (curLen > bestLen) { bestLen = curLen; bestC0 = curC0; bestC1 = c - 1 }
        curLen = 0
      }
    }
    if (bestLen >= threshold) qualifying.push({ r, c0: bestC0, c1: bestC1 })
  }
  /** @type {{ r0: number, r1: number, c0: number, c1: number }[]} */
  const bands = []
  for (const q of qualifying) {
    const prev = bands.at(-1)
    if (prev && q.r <= prev.r1 + 2) {
      prev.r1 = q.r
      prev.c0 = Math.min(prev.c0, q.c0)
      prev.c1 = Math.max(prev.c1, q.c1)
    } else {
      bands.push({ r0: q.r, r1: q.r, c0: q.c0, c1: q.c1 })
    }
  }
  if (!bands.length) {
    if (!fallback) return []
    bands.push({ r0: rMin, r1: rMax, c0: cMin, c1: cMax })
  }
  return bands.map(b => {
    const x0 = box[0] + (b.c0 / size) * w
    const x1 = box[0] + ((b.c1 + 1) / size) * w
    const y1 = box[3] - (b.r0 / size) * h
    const y0 = box[3] - ((b.r1 + 1) / size) * h
    return { x0, x1, cx: (x0 + x1) / 2, y0, y1, cy: (y0 + y1) / 2 }
  })
}

/**
 * Detect vertical stems in `parts`, ordered left to right (increasing x in font coordinates).
 * @param {any[]} parts
 * @param {number[]} box
 * @param {number} [size]
 * @param {boolean} [fallback] When true (default), return a single full-extent band if no vertical stems qualify.
 * @returns {Band[]}
 */
export function findVerticals(parts, box, size = 64, fallback = true) {
  const info = rasterInfo(parts, box, size)
  if (!info) return []
  const { mask, rMin, rMax, cMin, cMax } = info
  const w = box[2] - box[0], h = box[3] - box[1]
  const inkH = rMax - rMin + 1
  const threshold = Math.max(4, Math.floor(inkH * 0.32))
  /** @type {{ c: number, r0: number, r1: number }[]} */
  const qualifying = []
  for (let c = cMin; c <= cMax; c++) {
    let bestLen = 0, bestR0 = rMin, bestR1 = rMin
    let curLen = 0, curR0 = rMin
    for (let r = rMin; r <= rMax + 1; r++) {
      if (r <= rMax && mask[r * size + c]) {
        if (curLen === 0) curR0 = r
        curLen++
      } else if (curLen > 0) {
        if (curLen > bestLen) { bestLen = curLen; bestR0 = curR0; bestR1 = r - 1 }
        curLen = 0
      }
    }
    if (bestLen >= threshold) qualifying.push({ c, r0: bestR0, r1: bestR1 })
  }
  /** @type {{ c0: number, c1: number, r0: number, r1: number }[]} */
  const bands = []
  for (const q of qualifying) {
    const prev = bands.at(-1)
    if (prev && q.c <= prev.c1 + 2) {
      prev.c1 = q.c
      prev.r0 = Math.min(prev.r0, q.r0)
      prev.r1 = Math.max(prev.r1, q.r1)
    } else {
      bands.push({ c0: q.c, c1: q.c, r0: q.r0, r1: q.r1 })
    }
  }
  if (!bands.length) {
    if (!fallback) return []
    bands.push({ c0: cMin, c1: cMax, r0: rMin, r1: rMax })
  }
  return bands.map(b => {
    const x0 = box[0] + (b.c0 / size) * w
    const x1 = box[0] + ((b.c1 + 1) / size) * w
    const y1 = box[3] - (b.r0 / size) * h
    const y0 = box[3] - ((b.r1 + 1) / size) * h
    return { x0, x1, cx: (x0 + x1) / 2, y0, y1, cy: (y0 + y1) / 2 }
  })
}

/**
 * Measure the actual ink vertical span `[y0, y1]` of `parts` inside `band` at horizontal coordinate `cx`
 * (ignoring tall serifs or left/right stroke slant away from `cx`).
 * Falls back to `[band.y0, band.y1]` when no ink is found in the center slice.
 * @param {any[]} parts
 * @param {number[]} box
 * @param {Band} band
 * @param {number} cx
 * @param {number} [size]
 * @returns {[number, number]}
 */
function barSpanAtX(parts, box, band, cx, size = 128) {
  const info = rasterInfo(parts, box, size)
  if (!info) return [band.y0, band.y1]
  const { mask } = info
  const w = box[2] - box[0], h = box[3] - box[1]
  if (w <= 0 || h <= 0) return [band.y0, band.y1]
  const cMid = Math.round(((cx - box[0]) / w) * (size - 1))
  const cPad = Math.max(1, Math.round(size * 0.04))
  const c0 = Math.max(0, cMid - cPad), c1 = Math.min(size - 1, cMid + cPad)
  const r0 = Math.max(0, Math.floor(((box[3] - band.y1) / h) * size) - 1)
  const r1 = Math.min(size - 1, Math.ceil(((box[3] - band.y0) / h) * size) + 1)
  let topR = size, botR = -1
  for (let r = r0; r <= r1; r++) {
    const off = r * size
    for (let c = c0; c <= c1; c++) {
      if (!mask[off + c]) continue
      if (r < topR) topR = r
      if (r > botR) botR = r
      break
    }
  }
  if (botR < topR) return [band.y0, band.y1]
  return [box[3] - ((botR + 1) / size) * h, box[3] - (topR / size) * h]
}

/**
 * Normalize a Python-style slice `[start:end]` against length `m`.
 * @param {SliceSpec} spec
 * @param {number} m
 */
function normalizeSlice(spec, m) {
  const start = spec.start === null ? 0 : (spec.start < 0 ? Math.max(0, m + spec.start) : Math.min(m, spec.start))
  const end = spec.end === null ? m : (spec.end < 0 ? Math.max(0, m + spec.end) : Math.min(m, spec.end))
  return { start, end }
}

/**
 * Natural horizontal or vertical box of a glyph mapped from `EM_BOX` into `region`.
 * @param {any} composer
 * @param {any} child
 * @param {number[]} region
 */
function naturalBox(composer, child, region) {
  const glyph = typeof child === 'string' ? composer.glyph(child) : null
  return glyph ? mapped(glyph.box, EM_BOX, region) : region.slice()
}

/**
 * Group contours of a single placed part into non-overlapping bands along an axis (`'y'` top-to-bottom or `'x'` left-to-right).
 * Returns null if the contours do not separate into exactly `expected` bands.
 * @param {any} part
 * @param {'x' | 'y'} axis
 * @param {number} expected
 */
function splitPartBands(part, axis, expected) {
  const contours = part?.part?.contours
  if (!contours || contours.length < expected || expected < 1) return null
  /** @type {{ contour: any, b: number[], lo: number, hi: number }[]} */
  const items = contours.map((/** @type {any} */ contour) => {
    const b = pointsBox(contour.light)
    return { contour, b, lo: axis === 'x' ? b[0] : b[1], hi: axis === 'x' ? b[2] : b[3] }
  })
  // Sort: top-to-bottom for 'y' (decreasing hi), left-to-right for 'x' (increasing lo).
  items.sort((a, b) => axis === 'y' ? b.hi - a.hi : a.lo - b.lo)
  /** @type {{ contours: any[], lo: number, hi: number }[]} */
  const groups = []
  for (const item of items) {
    const prev = groups.at(-1)
    const overlaps = prev && (axis === 'y' ? item.hi >= prev.lo : item.lo <= prev.hi)
    if (overlaps) {
      prev.contours.push(item.contour)
      prev.lo = Math.min(prev.lo, item.lo)
      prev.hi = Math.max(prev.hi, item.hi)
    } else {
      groups.push({ contours: [item.contour], lo: item.lo, hi: item.hi })
    }
  }
  return groups.length === expected ? groups : null
}

/**
 * Remap a group of placed parts horizontally from `fromSpan` to `toSpan`, preserving vertical coordinates.
 * @param {any[]} parts
 * @param {[number, number]} fromSpan
 * @param {[number, number]} toSpan
 */
function remapPartsX(parts, fromSpan, toSpan) {
  const [fx0, fx1] = fromSpan, [tx0, tx1] = toSpan
  const fw = Math.max(fx1 - fx0, 1)
  return parts.map(p => {
    const [x0, y0, x1, y1] = p.target
    const nx0 = tx0 + ((x0 - fx0) / fw) * (tx1 - tx0)
    const nx1 = tx0 + ((x1 - fx0) / fw) * (tx1 - tx0)
    return { ...p, target: [nx0, y0, nx1, y1] }
  })
}

/**
 * Remap a group of placed parts vertically from `fromSpan` to `toSpan`, preserving horizontal coordinates.
 * @param {any[]} parts
 * @param {[number, number]} fromSpan
 * @param {[number, number]} toSpan
 */
function remapPartsY(parts, fromSpan, toSpan) {
  const [fy0, fy1] = fromSpan, [ty0, ty1] = toSpan
  const fh = Math.max(fy1 - fy0, 1)
  return parts.map(p => {
    const [x0, y0, x1, y1] = p.target
    const ny0 = ty0 + ((y0 - fy0) / fh) * (ty1 - ty0)
    const ny1 = ty0 + ((y1 - fy0) / fh) * (ty1 - ty0)
    return { ...p, target: [x0, ny0, x1, ny1] }
  })
}

/**
 * Measure the clear protruding stem fraction at the `'bottom'` or `'top'` of `parts` inside `box`:
 * the contiguous run of rows at that end where horizontal ink span stays narrow (`<= 0.38` of ink width),
 * stopping before any wide body or hanging side-vertical feet.
 * @param {any[]} parts
 * @param {number[]} box
 * @param {'bottom' | 'top'} side
 * @param {number} [size]
 * @returns {number}
 */
function clearStemFrac(parts, box, side, size = 64) {
  const info = rasterInfo(parts, box, size)
  if (!info) return 0
  const { mask, rMin, rMax, cMin, cMax } = info
  const inkW = cMax - cMin + 1
  const inkH = rMax - rMin + 1
  if (inkW <= 0 || inkH <= 0) return 0
  let stemRows = 0
  const start = side === 'bottom' ? rMax : rMin
  const step = side === 'bottom' ? -1 : 1
  for (let r = start; r >= rMin && r <= rMax; r += step) {
    const off = r * size
    let lo = size, hi = -1
    for (let c = cMin; c <= cMax; c++) {
      if (!mask[off + c]) continue
      if (c < lo) lo = c
      if (c > hi) hi = c
    }
    if (hi < lo) continue
    if ((hi - lo + 1) / inkW > 0.38) break
    stemRows++
  }
  return stemRows / inkH
}

/**
 * Piecewise-linear vertical warp of a placed part's contours (`light` and `heavy`) that expands
 * its clear protruding stem from `fromFrac` to `toFrac` while compressing its body cleanly.
 * Clones `part` and its contours so cached glyphs are never mutated.
 * @param {any} placedPart
 * @param {'bottom' | 'top'} side
 * @param {number} fromFrac
 * @param {number} toFrac
 */
function warpStemZone(placedPart, side, fromFrac, toFrac) {
  const part = placedPart?.part
  if (!part?.contours?.length || toFrac <= fromFrac + 0.02 || toFrac >= 0.7 || fromFrac <= 0.02) return placedPart
  const [, sy0, , sy1] = placedPart.source
  const sh = sy1 - sy0
  if (sh <= 0) return placedPart
  // When an odd number of vertical flips (e.g. ⿿) inverted the part, the drawn stem sits at the
  // opposite end in source coordinates.
  const flippedY = (placedPart.flips ?? []).filter((/** @type {any} */ f) => f.y).length % 2 === 1
  const srcSide = flippedY ? (side === 'bottom' ? 'top' : 'bottom') : side
  const sSplit = srcSide === 'bottom' ? sy0 + fromFrac * sh : sy1 - fromFrac * sh
  const tSplit = srcSide === 'bottom' ? sy0 + toFrac * sh : sy1 - toFrac * sh
  const bodyFrom = srcSide === 'bottom' ? [sSplit, sy1] : [sy0, sSplit]
  const bodyTo = srcSide === 'bottom' ? [tSplit, sy1] : [sy0, tSplit]
  const probe = { ...placedPart, target: placedPart.source, weight: [0, 0] }
  const bands = findHorizontals([probe], placedPart.source, 256, false)
    .filter(b => b.y0 >= bodyFrom[0] && b.y1 <= bodyFrom[1])
    .sort((a, b) => a.y0 - b.y0)
  const ink = bands.reduce((sum, b) => sum + b.y1 - b.y0, 0)
  const bodyHeight = bodyTo[1] - bodyTo[0]
  const freeStem = bands.length > 0
    ? (srcSide === 'bottom' ? bodyFrom[1] - bands[bands.length - 1].y1 : bands[0].y0 - bodyFrom[0])
    : 0
  const keepInk = ink + Math.max(0, freeStem)
  // Preserve horizontal strokes and the free protruding stem without bloating past 1x.
  const bodyScale = bands.length > 1
    ? Math.min(1, bodyHeight / (2 * ink))
    : (1 - toFrac) / (1 - fromFrac)
  const gapScale = (bodyHeight - keepInk * bodyScale) / Math.max(bodyFrom[1] - bodyFrom[0] - keepInk, 1e-6)
  /** @param {number} y */
  const mapBody = y => {
    let source = bodyFrom[0], target = bodyTo[0]
    for (let i = 0; i < bands.length; i++) {
      const b = bands[i]
      const segScale = i === 0 && srcSide === 'top' ? bodyScale : gapScale
      if (y < b.y0) return target + (y - source) * segScale
      target += (b.y0 - source) * segScale
      if (y <= b.y1) return target + (y - b.y0) * bodyScale
      target += (b.y1 - b.y0) * bodyScale
      source = b.y1
    }
    const tailScale = srcSide === 'bottom' ? bodyScale : gapScale
    return target + (y - source) * tailScale
  }
  /** @param {number} y */
  const mapY = y => {
    if (bands.length > 1 && y >= bodyFrom[0] && y <= bodyFrom[1]) return mapBody(y)
    if (y <= sSplit) return sy0 + ((y - sy0) / Math.max(sSplit - sy0, 1e-6)) * (tSplit - sy0)
    return tSplit + ((y - sSplit) / Math.max(sy1 - sSplit, 1e-6)) * (sy1 - tSplit)
  }
  /** @param {number[]} pts */
  const remapPts = pts => {
    const out = pts.slice()
    for (let i = 1; i < out.length; i += 2) out[i] = mapY(out[i])
    return out
  }
  const contours = part.contours.map((/** @type {any} */ c) => ({
    ...c,
    light: remapPts(c.light),
    // Keep growth local to each stroke; a heavy point can cross a compressed gap boundary.
    heavy: c.heavy.map((/** @type {number} */ value, /** @type {number} */ i) =>
      i % 2 ? mapY(c.light[i]) + (value - c.light[i]) * bodyScale : value),
    scaled: [c.scaled?.[0] ?? 1, (c.scaled?.[1] ?? 1) * bodyScale],
    ...(c.width ? { width: [c.width[0], c.width[1] * bodyScale] } : {}),
  }))
  return { ...placedPart, part: { ...part, contours } }
}

/** Compress the gaps of a disconnected bar stack before compressing its strokes.
 * The same affine map within each band preserves the master's growth response;
 * `scaled` and `width` carry that map into both weight balancers.
 * @param {any} base @param {number} count
 */
function fitBarStack(base, count) {
  const bands = splitPartBands(base, 'y', count)
  if (!bands || count < 2) return base
  const [sx, sy] = scaleOf(base)
  const bottom = bands[bands.length - 1].lo, top = bands[0].hi
  const ink = bands.reduce((sum, band) => sum + band.hi - band.lo, 0)
  const height = top - bottom
  const gap = Math.min(ink / count, base.part.contours[0].width?.[1] ?? ink / count)
  // Keep each inter-bar gap open (~1.5x bar thickness) so bars never crowd each other after weighting.
  const minTotalGap = (count - 1) * gap * 1.5
  const factor = Math.min(sx / sy, height / (ink + minTotalGap))
  if (!(factor > 1) || !(height > ink)) return base
  const gapScale = (height - ink * factor) / (height - ink)
  let edge = bottom, previous = bottom
  const contours = []
  for (const band of [...bands].reverse()) {
    edge += (band.lo - previous) * gapScale
    const start = edge
    for (const c of band.contours) {
      const map = (/** @type {number[]} */ points) => {
        const out = points.slice()
        for (let i = 1; i < out.length; i += 2) out[i] = start + (out[i] - band.lo) * factor
        return out
      }
      contours.push({ ...c, light: map(c.light), heavy: map(c.heavy),
        scaled: [c.scaled?.[0] ?? 1, (c.scaled?.[1] ?? 1) * factor],
        ...(c.width ? { width: [c.width[0], c.width[1] * factor] } : {}),
      })
    }
    edge += (band.hi - band.lo) * factor
    previous = band.hi
  }
  return { ...base, part: { ...base.part, contours } }
}

/**
 * Layout a slice-modified overlay `⿻[start:end] A B`.
 * `A` is the vertical component; `B` is the horizontal component.
 * @param {any} composer
 * @param {any[]} children
 * @param {SliceSpec} spec
 * @param {number[]} region
 */
function layoutSliceOverlay(composer, children, spec, region) {
  const rW = region[2] - region[0], rH = region[3] - region[1]
  if (rW <= 0 || rH <= 0) return null
  const faceW = (composer.face?.[2] ?? EM_BOX[2]) - (composer.face?.[0] ?? EM_BOX[0])
  const natB = naturalBox(composer, children[1], region)
  const probeB = composer.node(children[1], natB)
  const probeBoxB = groupBox(probeB, natB)
  const probeH = findHorizontals(probeB, probeBoxB)
  if (!probeH.length) return null

  const { start, end } = normalizeSlice(spec, probeH.length)
  const topProtrude = start === 0
  const botProtrude = end === probeH.length

  // When B is a pure horizontal bar stack (no vertical stems, e.g. 一/二/三) and A has a horizontal
  // body with a protruding stem on the non-protruding side (e.g. 申/甲/中 in ⿻[:-1]申二, or 由 in
  // ⿻[1:]由二), place B on A's protruding stem instead of across A's body.
  const natA = naturalBox(composer, children[0], region)
  const probeBV = findVerticals(probeB, probeBoxB, 64, false)
  const bBoxW = probeBoxB[2] - probeBoxB[0], bBoxH = probeBoxB[3] - probeBoxB[1]
  const hasVerticalStem = probeBV.some(b => (b.x1 - b.x0) < bBoxW * 0.6 || bBoxH > bBoxW * 1.2)
  /** @type {'bottom' | 'top' | null} */
  let stemZoneMode = null
  let stemFromFrac = 0
  let stemToFrac = 0
  // Inside a nested slot (such as ⿳ inside 𡉃), fill the slot's full width instead of
  // double-applying EM_BOX sidebearings from natB.
  const nestedSlot = rW < faceW * 0.75
  const stemBX0 = nestedSlot ? region[0] : natB[0]
  const stemBX1 = nestedSlot ? region[2] : natB[2]
  let bTarget
  if (!hasVerticalStem && topProtrude !== botProtrude) {
    const probeA = composer.node(children[0], natA)
    const probeBoxA = groupBox(probeA, natA)
    const probeAH = findHorizontals(probeA, probeBoxA, 64, false)
    const aInkH = probeBoxA[3] - probeBoxA[1]
    if (probeAH.length && aInkH > 1) {
      const m = probeH.length
      const side = topProtrude ? 'bottom' : 'top'
      const clearFrac = clearStemFrac(probeA, probeBoxA, side)
      if (clearFrac >= 0.08) {
        stemZoneMode = side
        stemFromFrac = clearFrac
        const minStem = m === 1 ? 0.22 : (m === 2 ? 0.35 : Math.min(0.46, 0.22 + 0.07 * m))
        stemToFrac = Math.max(clearFrac, minStem)
        const frac = m === 1 ? 0.50 : Math.min(0.78, m / (m + 0.7))
        const bH = m === 1
          ? Math.min(probeBoxB[3] - probeBoxB[1], stemToFrac * rH * 0.5)
          : stemToFrac * rH * frac
        bTarget = side === 'bottom'
          ? [stemBX0, region[1], stemBX1, region[1] + Math.max(bH, rH * 0.08)]
          : [stemBX0, region[3] - Math.max(bH, rH * 0.08), stemBX1, region[3]]
      }
    }
  }

  if (!bTarget) {
    const padTop = topProtrude ? rH * 0.17 : 0
    const padBot = botProtrude ? rH * 0.17 : 0

    // Keep B's natural horizontal width inside region, and reserve vertical room for A's protrusion.
    bTarget = [
      natB[0],
      Math.max(region[1] + padBot, natB[1] + (botProtrude ? Math.max(0, padBot - (natB[1] - region[1])) : 0)),
      natB[2],
      Math.min(region[3] - padTop, natB[3] - (topProtrude ? Math.max(0, padTop - (region[3] - natB[3])) : 0)),
    ]
    if (bTarget[3] - bTarget[1] < rH * 0.25) {
      bTarget[1] = region[1] + padBot
      bTarget[3] = region[3] - padTop
    }
  }

  let partsB = composer.node(children[1], bTarget)
  let boxB = groupBox(partsB, bTarget)
  if (stemZoneMode) {
    if ((boxB[2] - boxB[0]) < (stemBX1 - stemBX0) * 0.95) {
      partsB = remapPartsX(partsB, [boxB[0], boxB[2]], [stemBX0, stemBX1])
      boxB = groupBox(partsB, bTarget)
    }
    if (partsB.length === 1) partsB = [fitBarStack(partsB[0], probeH.length)]
  }
  const H = findHorizontals(partsB, boxB)
  if (!H.length) return null

  const norm = normalizeSlice(spec, H.length)
  const bW = boxB[2] - boxB[0], bCx = (boxB[0] + boxB[2]) / 2
  let aY1
  if (norm.start === 0) {
    aY1 = region[3]
  } else {
    const band = H[Math.min(norm.start - 1, H.length - 1)]
    if (stemZoneMode) {
      const [by0, by1] = barSpanAtX(partsB, boxB, band, bCx)
      aY1 = by1 - 0.15 * (by1 - by0)
    } else {
      aY1 = band.cy
    }
  }
  let aY0
  if (norm.end === H.length) {
    aY0 = region[1]
  } else {
    const band = H[Math.min(norm.end, H.length - 1)]
    if (stemZoneMode) {
      const [by0, by1] = barSpanAtX(partsB, boxB, band, bCx)
      aY0 = by0 + 0.15 * (by1 - by0)
    } else {
      aY0 = band.cy
    }
  }
  if (aY1 <= aY0 + 1) return null

  // Center A horizontally on B, keeping A's natural width (clamped inside B when A is wider).
  const aNatW = natA[2] - natA[0]
  const aW = stemZoneMode
    ? (nestedSlot ? bW * 0.84 : (aNatW > bW * 0.85 ? bW * 0.80 : aNatW))
    : (aNatW > bW * 0.72 ? bW * 0.64 : aNatW)
  const aTarget = [bCx - aW / 2, aY0, bCx + aW / 2, aY1]
  let partsA = composer.node(children[0], aTarget)
  if (stemZoneMode) {
    const boxA = groupBox(partsA, aTarget)
    if (boxA[1] > aY0 + 1 || boxA[3] < aY1 - 1) {
      partsA = remapPartsY(partsA, [boxA[1], boxA[3]], [aY0, aY1])
    }
    if (partsA.length === 1 && stemToFrac > stemFromFrac + 0.02) {
      partsA = [warpStemZone(partsA[0], stemZoneMode, stemFromFrac, stemToFrac)]
    }
    if (partsA.length === 1 && partsB.length === 1 && probeH.length > 1) {
      const overlay = {}
      partsA[0].stemOverlay = { overlay, body: true }
      partsB[0].stemOverlay = { overlay, body: false }
    }
  }

  return [...partsA, ...partsB]
}

/** Settle a stem overlay's white space after the enclosing layout and weight passes.
 * All horizontal bands share one gap budget; translating a band preserves its stroke weight.
 * @param {any[]} parts
 */
export function settleStemOverlays(parts) {
  const groups = new Map()
  for (const p of parts) {
    if (!p.stemOverlay) continue
    const key = p.stemOverlay.overlay
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(p)
  }
  for (const group of groups.values()) {
    if (group.length !== 2) continue
    const body = group.find((/** @type {any} */ p) => p.stemOverlay.body)
    const bars = group.find((/** @type {any} */ p) => !p.stemOverlay.body)
    if (!body || !bars || group.some((/** @type {any} */ p) => p.hostPlacement)) continue
    const inkBox = (/** @type {any} */ p) => union(drawnContours(p).map(pointsBox))
    const bodyBox = inkBox(body), barsBox = inkBox(bars)
    const frameKey = bars.stemOverlay.overlay.frame
    const frame = frameKey ? parts.filter(p => p.stemOverlayFrame === frameKey) : []
    const bodyBands = findHorizontals([body], bodyBox, 512, false)
    const barBands = findHorizontals([bars], barsBox, 512, false)
    if (bodyBands.length < 2 || barBands.length < 2) continue
    const bands = [...bodyBands, ...barBands].sort((a, b) => a.y0 - b.y0)
    if (bands.some((b, i) => i > 0 && b.y0 <= bands[i - 1].y1)) continue
    const lo = bands[0].y0, hi = bands[bands.length - 1].y1
    const ink = bands.reduce((sum, b) => sum + b.y1 - b.y0, 0)
    // Keep the free end's protruding stem intact (do not steal its reach into the inter-bar gaps).
    const start = lo
    const gap = (hi - lo - ink) / (bands.length - 1)
    if (!(gap > 0)) continue
    const knots = [[Math.min(bodyBox[1], barsBox[1]), Math.min(bodyBox[1], barsBox[1])]]
    let edge = start
    for (const band of bands) {
      knots.push([band.y0, edge], [band.y1, edge + band.y1 - band.y0])
      edge += band.y1 - band.y0 + gap
    }
    const top = Math.max(bodyBox[3], barsBox[3])
    knots.push([top, top])
    const mapY = (/** @type {number} */ y) => {
      for (let i = 1; i < knots.length; i++) {
        const [a, b] = knots[i - 1], [c, d] = knots[i]
        if (y <= c && c > a) return b + (y - a) * (d - b) / (c - a)
      }
      return y
    }
    for (const p of group) {
      const sy = scaleOf(p)[1] * (p.flips ?? []).reduce((/** @type {number} */ s, /** @type {any} */ f) => f.y ? -s : s, 1)
      if (!sy) continue
      const drawn = drawnContours(p)
      p.part = { ...p.part, contours: p.part.contours.map((/** @type {any} */ c, /** @type {number} */ k) => {
        const light = c.light.slice(), heavy = c.heavy.slice()
        for (let i = 1; i < light.length; i += 2) {
          const shift = (mapY(drawn[k][i]) - drawn[k][i]) / sy
          light[i] += shift
          heavy[i] += shift
        }
        return { ...c, light, heavy }
      }) }
      delete p.stemOverlay
    }
    if (frame.length) {
      // Weighted serif tips may reach the enclosure spine after the layout's clearance
      // check. Recede only the end facing the spine; the free edge and stroke heights stay put.
      const box = inkBox(bars), region = union([...frame.map(inkBox), box]), size = 512
      const outer = fill(groupRings(frame, 24), size, region)
      const inner = fill(groupRings([bars], 24), size, region)
      const unit = (region[2] - region[0]) / size
      const left = (frame[0].flips ?? []).filter((/** @type {any} */ f) => f.x).length % 2 === 0
      const column = (/** @type {number} */ x) => left ? x : size - 1 - x
      const middle = column(Math.floor(((box[0] + box[2]) / 2 - region[0]) / unit))
      const clearance = Math.min(12, barBands.reduce((s, b) => s + b.y1 - b.y0, 0) / barBands.length / 4)
      let inset = 0
      for (let y = 0; y < size; y++) {
        const row = y * size
        let first = 0
        while (first < size && !inner[row + column(first)]) first++
        if (first === size) continue
        let last = Math.min(size - 1, middle)
        while (last >= 0 && !outer[row + column(last)]) last--
        if (last >= 0) {
          const x = left ? region[0] + first * unit : region[2] - first * unit
          const movement = (left ? box[2] - x : x - box[0]) / (box[2] - box[0])
          if (movement > 0) inset = Math.max(inset, (clearance - (first - last - 1) * unit) / movement)
        }
      }
      if (inset > 0 && inset < (box[2] - box[0]) * 0.08) {
        const sx = scaleOf(bars)[0] * (bars.flips ?? []).reduce((/** @type {number} */ s, /** @type {any} */ f) => f.x ? -s : s, 1)
        const drawn = drawnContours(bars)
        bars.part = { ...bars.part, contours: bars.part.contours.map((/** @type {any} */ c, /** @type {number} */ k) => {
          const light = c.light.slice(), heavy = c.heavy.slice()
          for (let i = 0; i < light.length; i += 2) {
            const reach = left ? box[2] - drawn[k][i] : box[0] - drawn[k][i]
            const shift = inset * reach / (box[2] - box[0]) / sx
            light[i] += shift
            heavy[i] += shift
          }
          return { ...c, light, heavy }
        }) }
      }
    }
  }
  for (const p of parts) delete p.stemOverlayFrame
}

/**
 * Expand a `MatrixSpec` or `SliceSpec` into a `rows × cols` matrix of single-character cells.
 * @param {OverlayHalf} spec
 * @param {number} m Number of horizontals
 * @param {number} n Number of verticals
 * @returns {string[][]}
 */
function expandMatrix(spec, m, n) {
  const cols = Math.max(1, n)
  if (spec.kind === 'slice') {
    const rows = Math.max(1, m)
    const { start, end } = normalizeSlice(spec, rows)
    return Array.from({ length: rows }, (_, i) => Array(cols).fill(i >= start && i < end ? 'x' : '.'))
  }
  return spec.rows.map(row => {
    if (row === '') return Array(cols).fill('x')
    if (row === '.') return Array(cols).fill('.')
    if (row === 'l') return Array(cols).fill('l')
    if (row === 'r') return Array(cols).fill('r')
    const chars = [...row]
    if (chars.length === cols) return chars
    if (chars.length < cols) return [...chars, ...Array(cols - chars.length).fill(chars.at(-1) ?? 'x')]
    return chars.slice(0, cols)
  })
}

/**
 * Analyze one row of a crossing matrix to determine its left/right anchor modes against verticals `V`.
 * @param {string[]} row
 */
function analyzeRowHorizontal(row) {
  const C = row.length
  if (row.every(ch => ch === 'l')) return { leftMode: 'protrude', leftCol: 0, rightMode: 'touch', rightCol: 0 }
  if (row.every(ch => ch === 'r')) return { leftMode: 'touch', leftCol: C - 1, rightMode: 'protrude', rightCol: C - 1 }
  let jL = -1, jR = -1
  for (let j = 0; j < C; j++) {
    if (isCrossCell(row[j]) || row[j] === '_' || row[j] === '.') {
      if (jL < 0) jL = j
      jR = j
    }
  }
  if (jL < 0) return { leftMode: 'protrude', leftCol: 0, rightMode: 'protrude', rightCol: C - 1 }
  const leftCh = row[jL], rightCh = row[jR]
  const leftMode = isCrossCell(leftCh)
    ? (jL === 0 ? 'protrude' : 'cross')
    : leftCh === '_' ? 'touch' : (jL === 0 ? 'cover' : 'cross')
  const rightMode = isCrossCell(rightCh)
    ? (jR === C - 1 ? 'protrude' : 'cross')
    : rightCh === '_' ? 'touch' : (jR === C - 1 ? 'cover' : 'cross')
  return { leftMode, leftCol: jL, rightMode, rightCol: jR }
}

/**
 * Resolve horizontal endpoints `[lx, rx]` for a row spec given verticals `V` and `region`.
 * @param {{ leftMode: string, leftCol: number, rightMode: string, rightCol: number }} rowSpec
 * @param {Band[]} V
 * @param {number[]} region
 * @param {number} stem
 * @param {number} hPad
 * @returns {[number, number]}
 */
function resolveRowSpanX(rowSpec, V, region, stem, hPad) {
  const C = V.length
  const jL = Math.min(Math.max(rowSpec.leftCol, 0), C - 1)
  const jR = Math.min(Math.max(rowSpec.rightCol, 0), C - 1)
  let lx
  if (rowSpec.leftMode === 'protrude') lx = Math.max(region[0], V[jL].x0 - hPad)
  else if (rowSpec.leftMode === 'touch') lx = V[jL].cx
  else if (rowSpec.leftMode === 'cover') lx = Math.max(region[0], V[jL].x0 - stem * 0.4)
  else lx = jL > 0 ? (V[jL - 1].cx + V[jL].x0) / 2 : Math.max(region[0], V[0].x0 - hPad)

  let rx
  if (rowSpec.rightMode === 'protrude') rx = Math.min(region[2], V[jR].x1 + hPad)
  else if (rowSpec.rightMode === 'touch') rx = V[jR].cx
  else if (rowSpec.rightMode === 'cover') rx = Math.min(region[2], V[jR].x1 + stem * 0.4)
  else rx = jR < C - 1 ? (V[jR].x1 + V[jR + 1].cx) / 2 : Math.min(region[2], V[C - 1].x1 + hPad)

  if (rx <= lx + stem * 0.5) {
    if (rowSpec.leftMode === 'protrude') lx = region[0]
    if (rowSpec.rightMode === 'protrude') rx = region[2]
  }
  return [lx, rx]
}

/**
 * Layout a matrix-modified (or reverse-matrix `front|back`) overlay `⿻[matrix] A B`.
 * @param {any} composer
 * @param {any[]} children
 * @param {OverlayModifier} parsed
 * @param {number[]} region
 */
function layoutMatrixOverlay(composer, children, parsed, region) {
  const rW = region[2] - region[0], rH = region[3] - region[1]
  const stem = composer.stem0?.[0]?.[0] ?? rW * 0.06

  // Probe natural geometry of A and B.
  const natA = naturalBox(composer, children[0], region)
  const natB = naturalBox(composer, children[1], region)
  const probeA = composer.node(children[0], natA)
  const probeB = composer.node(children[1], natB)
  const probeBoxA = groupBox(probeA, natA)
  const probeBoxB = groupBox(probeB, natB)
  const probeV = findVerticals(probeA, probeBoxA)
  const probeH = findHorizontals(probeB, probeBoxB)
  if (!probeV.length || !probeH.length) return null

  const matrix = expandMatrix(parsed.front, probeH.length, probeV.length)
  const R = matrix.length, C = matrix[0].length
  const rowSpecs = matrix.map(analyzeRowHorizontal)

  // Check if all rows are purely vertical slice constraints (uniform x / . rows with at least one .).
  const allRowsUniform = matrix.every(row => row.every(ch => ch === row[0]))
  const onlyVerticalSlice = allRowsUniform && matrix.every(row => row[0] === 'x' || row[0] === '.') && matrix.some(row => row[0] === '.')
  if (onlyVerticalSlice && !parsed.back) {
    const firstX = matrix.findIndex(row => row[0] === 'x')
    let lastX = -1
    for (let i = R - 1; i >= 0; i--) if (matrix[i][0] === 'x') { lastX = i; break }
    if (firstX >= 0 && lastX >= firstX) {
      const start = firstX === 0 ? null : firstX
      const end = lastX === R - 1 ? null : lastX + 1
      return layoutSliceOverlay(composer, children, { kind: 'slice', start, end }, region)
    }
  }

  // Horizontal padding on A when B protrudes past A's leftmost/rightmost vertical.
  const leftProtrude = rowSpecs.some(s => s.leftMode === 'protrude')
  const rightProtrude = rowSpecs.some(s => s.rightMode === 'protrude')
  const pureSideLeft = rowSpecs.every(s => s.leftMode === 'protrude' && s.rightMode === 'touch' && s.rightCol === 0)
  const pureSideRight = rowSpecs.every(s => s.rightMode === 'protrude' && s.leftMode === 'touch' && s.leftCol === C - 1)
  const hPadLeft = pureSideLeft ? rW * 0.34 : rW * 0.16
  const hPadRight = pureSideRight ? rW * 0.34 : rW * 0.16

  // Vertical constraints from top/bottom rows of matrix.
  const topAllDot = matrix[0].every(ch => ch === '.')
  const botAllDot = matrix[R - 1].every(ch => ch === '.')
  const segLetters = matrix.flat().filter(ch => ch in SEGMENT_INDEX)
  const segIndex = segLetters.length ? SEGMENT_INDEX[/** @type {'a'|'b'|'c'|'d'} */ (segLetters[0])] : -1

  // Place A in region, reserving horizontal margin where B protrudes.
  const aAvailX0 = region[0] + (leftProtrude ? hPadLeft : 0)
  const aAvailX1 = region[2] - (rightProtrude ? hPadRight : 0)
  const aAvailW = Math.max(aAvailX1 - aAvailX0, rW * 0.35)
  const aNatW = natA[2] - natA[0]
  let aX0, aX1
  if (aNatW < aAvailW * 0.55) {
    const cx = (aAvailX0 + aAvailX1) / 2
    aX0 = cx - aNatW / 2
    aX1 = cx + aNatW / 2
  } else {
    aX0 = aAvailX0
    aX1 = aAvailX1
  }
  const aTarget = [aX0, region[1], aX1, region[3]]
  let partsA = composer.node(children[0], aTarget)
  const boxA = groupBox(partsA, aTarget)
  const V = findVerticals(partsA, boxA)
  if (!V.length) return null

  // Detect any top cap (like 冂) or bottom base (like 凵) on A so B sits inside A's stem band.
  const aHoriz = findHorizontals(partsA, boxA)
  const aInkH = boxA[3] - boxA[1]
  const topCap = aHoriz.find(b => b.cy > boxA[1] + 0.78 * aInkH && (b.x1 - b.x0) > (boxA[2] - boxA[0]) * 0.45)
  const botBase = [...aHoriz].reverse().find(b => b.cy < boxA[1] + 0.22 * aInkH && (b.x1 - b.x0) > (boxA[2] - boxA[0]) * 0.45)

  // Compute B's vertical band inside A.
  let bY0, bY1
  if (segIndex >= 0) {
    const segCount = Math.max(2, segIndex + 1)
    const bandH = aInkH / segCount
    const bandTop = boxA[3] - segIndex * bandH
    const bandBot = bandTop - bandH
    const bNatH = Math.min(natB[3] - natB[1], bandH * 0.75)
    const cy = (bandTop + bandBot) / 2
    bY0 = cy - bNatH / 2
    bY1 = cy + bNatH / 2
  } else {
    const gap = Math.max(stem * 1.1, aInkH * 0.14)
    const interiorTop = topCap ? topCap.y0 - gap : (topAllDot ? boxA[3] : boxA[3] - aInkH * 0.18)
    const interiorBot = botBase ? botBase.y1 + gap : (botAllDot ? boxA[1] : boxA[1] + aInkH * 0.18)
    const availH = Math.max(interiorTop - interiorBot, rH * 0.2)
    if (probeH.length === 1) {
      const bNatH = Math.min(natB[3] - natB[1], availH)
      const cy = (interiorTop + interiorBot) / 2
      bY0 = cy - bNatH / 2
      bY1 = cy + bNatH / 2
    } else {
      // Multi-bar horizontal (e.g., 二, 三): distribute comfortably inside the stem interior.
      bY0 = interiorBot
      bY1 = interiorTop
    }
  }

  // Resolve horizontal span [lx, rx] for each row of the matrix.
  const hPad = Math.max(hPadLeft, hPadRight)
  const spans = rowSpecs.map(spec => resolveRowSpanX(spec, V, region, stem, hPad))
  const unionLx = Math.min(...spans.map(s => s[0]))
  const unionRx = Math.max(...spans.map(s => s[1]))
  const bTarget = [unionLx, bY0, unionRx, bY1]
  let partsB = composer.node(children[1], bTarget)

  // Align each horizontal stroke of B to its row's exact [lx, rx] when B's strokes separate cleanly
  // (e.g., 二 has 2 contours whose top bar is shorter than the bottom bar, or mixed rows like [_xx_,]).
  if (R >= 1) {
    if (partsB.length === 1 && R >= 1) {
      const bands = splitPartBands(partsB[0], 'y', R)
      if (bands) {
        const base = partsB[0]
        partsB = bands.map((band, i) => {
          const sub = derived(base.part, band.contours)
          const cur = mapped(sub.box, base.source, base.target)
          const [lx, rx] = spans[Math.min(i, spans.length - 1)]
          /** @type {any} */
          const out = placed(sub, sub.box, [lx, cur[1], rx, cur[3]], base.native, base.origin, base.weight)
          if (base.flips) out.flips = base.flips
          return out
        })
      }
    } else if (partsB.length === R) {
      /** @type {{ p: any, idx: number, b: number[] }[]} */
      const ordered = partsB.map((/** @type {any} */ p, /** @type {number} */ idx) => ({ p, idx, b: drawnBox(p) }))
        .sort((/** @type {{ b: number[] }} */ a, /** @type {{ b: number[] }} */ b) => (b.b[1] + b.b[3]) - (a.b[1] + a.b[3]))
      ordered.forEach((entry, i) => {
        const [lx, rx] = spans[Math.min(i, spans.length - 1)]
        entry.p = remapPartsX([entry.p], [entry.b[0], entry.b[2]], [lx, rx])[0]
      })
      partsB = ordered.map(e => e.p)
    }
  }

  // Handle per-column vertical trimming when some columns have '.' at top or bottom (e.g., ⿻[,._]〢二).
  const placedH = findHorizontals(partsB, groupBox(partsB, bTarget))
  if (placedH.length >= 1) {
    const colTops = Array.from({ length: C }, (_, j) => {
      let leadDots = 0
      while (leadDots < R && matrix[leadDots][j] === '.') leadDots++
      return leadDots > 0 ? placedH[Math.min(leadDots - 1, placedH.length - 1)].cy : null
    })
    const colBots = Array.from({ length: C }, (_, j) => {
      let trailDots = 0
      while (trailDots < R && matrix[R - 1 - trailDots][j] === '.') trailDots++
      return trailDots > 0 ? placedH[Math.max(0, placedH.length - trailDots)].cy : null
    })
    const hasPerColTrim = colTops.some(v => v !== null) || colBots.some(v => v !== null)
    if (hasPerColTrim) {
      if (partsA.length === 1 && C > 1) {
        const vBands = splitPartBands(partsA[0], 'x', C)
        if (vBands) {
          const base = partsA[0]
          partsA = vBands.map((band, j) => {
            const sub = derived(base.part, band.contours)
            const cur = mapped(sub.box, base.source, base.target)
            const ny1 = colTops[j] ?? cur[3]
            const ny0 = colBots[j] ?? cur[1]
            /** @type {any} */
            const out = placed(sub, sub.box, [cur[0], Math.min(ny0, ny1 - 1), cur[2], Math.max(ny1, ny0 + 1)], base.native, base.origin, base.weight)
            if (base.flips) out.flips = base.flips
            return out
          })
        }
      } else if (colTops.every(v => v !== null) || colBots.every(v => v !== null)) {
        const curBoxA = groupBox(partsA, aTarget)
        const ny1 = colTops.every(v => v !== null) ? Math.min(.../** @type {number[]} */ (colTops)) : curBoxA[3]
        const ny0 = colBots.every(v => v !== null) ? Math.max(.../** @type {number[]} */ (colBots)) : curBoxA[1]
        if (ny1 > ny0 + 1) partsA = remapPartsY(partsA, [curBoxA[1], curBoxA[3]], [ny0, ny1])
      }
    }
  }

  // Apply reverse matrix (`|back`), where B acts as vertical and A acts as horizontal.
  if (parsed.back) {
    const aH = findHorizontals(partsA, groupBox(partsA, aTarget))
    const bV = findVerticals(partsB, groupBox(partsB, bTarget))
    if (aH.length && bV.length) {
      const backMatrix = expandMatrix(parsed.back, aH.length, bV.length)
      const bTopDot = backMatrix[0].every(ch => ch === '.')
      const bBotDot = backMatrix[backMatrix.length - 1].every(ch => ch === '.')
      if (bTopDot || bBotDot) {
        const curBoxB = groupBox(partsB, bTarget)
        const ny1 = bTopDot ? aH[0].cy : curBoxB[3]
        const ny0 = bBotDot ? aH[aH.length - 1].cy : curBoxB[1]
        if (ny1 > ny0 + 1) partsB = remapPartsY(partsB, [curBoxB[1], curBoxB[3]], [ny0, ny1])
      }
    }
  }

  return [...partsA, ...partsB]
}

/**
 * Parameterized overlay entry point for `⿻[note] A B`.
 * Returns placed parts, or `null` to fall back to standard overlay layout.
 * @param {any} composer
 * @param {any[]} children
 * @param {string | undefined} note
 * @param {number[]} region
 */
export function parameterizedOverlay(composer, children, note, region) {
  if (children.length !== 2 || !note || composer.partial) return null
  const parsed = parseOverlayModifier(note)
  if (!parsed || isTrivialOverlayModifier(parsed)) return null
  if (parsed.front.kind === 'slice' && !parsed.back) {
    return layoutSliceOverlay(composer, children, parsed.front, region)
  }
  return layoutMatrixOverlay(composer, children, parsed, region)
}

/** The share of a frame at its open side in which no pocket begins. */
const MOUTH = 0.15

/** Boxes line by line: those that share at least half of the wider one's extent from `a0` to `a1`
 *  stand in one line, ordered along `b0` and `b1` within it.
 *  @template {Record<string, any>} T
 *  @param {T[]} rooms @param {string} a0 @param {string} a1 @param {string} b0 @param {string} b1 @returns {T[]} */
function inLines(rooms, a0, a1, b0, b1) {
  const mid = (/** @type {T} */ r, /** @type {string} */ x, /** @type {string} */ y) => r[x] + r[y]
  /** @type {T[][]} */
  const lines = []
  for (const room of [...rooms].sort((p, q) => mid(p, a0, a1) - mid(q, a0, a1) || mid(p, b0, b1) - mid(q, b0, b1))) {
    const line = lines.find(([first]) => Math.min(first[a1], room[a1]) - Math.max(first[a0], room[a0])
      >= 0.5 * Math.max(first[a1] - first[a0], room[a1] - room[a0]))
    if (line) line.push(room)
    else lines.push([room])
  }
  return lines.flatMap(line => line.sort((p, q) => mid(p, b0, b1) - mid(q, b0, b1)))
}

/**
 * Find all distinct ink-separated enclosed/semi-enclosed pockets of `outer` for `op`,
 * ordered according to Bai-IDS §6.6.
 * @param {any} composer
 * @param {string} op
 * @param {any[]} outer
 * @param {number[]} region
 * @param {number} [size]
 * @param {boolean} [infer] Require walls across the center of an unnumbered opening.
 * @returns {number[][]}
 */
export function indexedEnclosureRooms(composer, op, outer, region, size = 48, infer = false) {
  const sides = composer.ENCLOSE[op]
  if (!sides) return []
  const C = composer.C
  const ink = fill(groupRings(outer), size, region)
  const margin = Math.max(1, pyRound(C.ROOM_MARGIN * composer.stem0[0][0] / ((region[2] - region[0]) / size)))
  const workingBlocked = new Uint8Array(grown(ink, size, margin))

  // 2D prefix sums over `ink` to test whether closed sides and inter-pocket walls have ink.
  const pre = new Int32Array((size + 1) * (size + 1))
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      pre[(r + 1) * (size + 1) + c + 1] =
        ink[r * size + c] + pre[r * (size + 1) + c + 1] + pre[(r + 1) * (size + 1) + c] - pre[r * (size + 1) + c]
    }
  }
  /** @param {number} r0 @param {number} r1 @param {number} c0 @param {number} c1 */
  const sum = (r0, r1, c0, c1) => r1 <= r0 || c1 <= c0
    ? 0
    : pre[r1 * (size + 1) + c1] - pre[r0 * (size + 1) + c1] - pre[r1 * (size + 1) + c0] + pre[r0 * (size + 1) + c0]

  let inkTop = size, inkBottom = -1, inkLeft = size, inkRight = -1
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!ink[r * size + c]) continue
      if (r < inkTop) inkTop = r
      if (r > inkBottom) inkBottom = r
      if (c < inkLeft) inkLeft = c
      if (c > inkRight) inkRight = c
    }
  }
  if (inkBottom < 0) return []

  const rowMin = sides.includes('T') ? 0 : inkTop
  const rowMax = sides.includes('B') ? size : inkBottom + 1
  const colMin = sides.includes('L') ? 0 : inkLeft
  const colMax = sides.includes('R') ? size : inkRight + 1
  const sideChars = [...sides]
  // A closed counter and an open bay may have three walls in common.
  const directions = /** @type {const} */ (['L', 'R', 'T', 'B'])
  const open = infer && sides.length === 3 ? directions.find(s => !sides.includes(s)) : null

  /** Whether a box lies in the outermost strip of the open side, where only stroke tips stand
   *  round it. @param {{ r0: number, r1: number, c0: number, c1: number }} room */
  const atMouth = ({ r0, r1, c0, c1 }) => {
    const down = MOUTH * (inkBottom + 1 - inkTop), across = MOUTH * (inkRight + 1 - inkLeft)
    return op === '⿵' ? r0 > inkBottom + 1 - down : op === '⿶' ? r1 < inkTop + down
      : op === '⿷' ? c0 > inkRight + 1 - across : op === '⿼' ? c1 < inkLeft + across : false
  }

  /** @type {{ area: number, r0: number, r1: number, c0: number, c1: number, blocked: number }[]} */
  const rooms = []
  const heights = new Int32Array(size)

  for (let iter = 0; iter < 24; iter++) {
    /** @type {typeof rooms[number] | null} */
    let best = null
    heights.fill(0)
    for (let row = rowMin; row < rowMax; row++) {
      for (let c = 0; c < size; c++) heights[c] = workingBlocked[row * size + c] ? 0 : heights[c] + 1
      /** @type {number[]} */
      const stack = []
      for (let col = colMin; col <= colMax; col++) {
        const h = col < colMax ? heights[col] : 0
        while (stack.length && heights[/** @type {number} */ (stack.at(-1))] >= h) {
          const top = /** @type {number} */ (stack.pop())
          const height = heights[top]
          const left = stack.length ? /** @type {number} */ (stack.at(-1)) + 1 : colMin
          const width = col - left
          if (!height || !width) continue
          const r0 = row - height + 1, r1 = row + 1, c0 = left, c1 = col
          // A tip of a brush stroke near a corner can look like an extra wall.
          // Keep the full search span for explicit indices so their order stays stable.
          const dx = infer ? Math.floor(width / 3) : 0, dy = infer ? Math.floor(height / 3) : 0
          const closed = {
            L: sum(r0 + dy, r1 - dy, 0, c0),
            R: sum(r0 + dy, r1 - dy, c1, size),
            T: sum(0, r0, c0 + dx, c1 - dx),
            B: sum(r1, size, c0 + dx, c1 - dx),
          }
          if (sideChars.every(s => closed[/** @type {'L'|'R'|'T'|'B'} */ (s)] > 0)) {
            const area = height * width
            if (!best || area > best.area) best = { area, r0, r1, c0, c1, blocked: open && closed[open] ? 1 : 0 }
          }
        }
        stack.push(col)
      }
    }
    if (!best) break
    if (rooms.length > 0 && (best.area < rooms[0].area * 0.16 || best.area < 4)) break

    // Mask this candidate so the next iteration explores a different area.
    for (let r = best.r0; r < best.r1; r++) {
      for (let c = best.c0; c < best.c1; c++) workingBlocked[r * size + c] = 1
    }

    // Accept only if separated by actual ink from every already-found pocket.
    const separated = rooms.every(prev => {
      if (best.c1 <= prev.c0 || prev.c1 <= best.c0) {
        const g0 = Math.min(best.c1, prev.c1), g1 = Math.max(best.c0, prev.c0)
        const rLo = Math.min(best.r0, prev.r0), rHi = Math.max(best.r1, prev.r1)
        if (sum(rLo, rHi, g0, g1) > 0) return true
        // Boxes that lie corner to corner can also be parted by a stroke between their rows.
        if (infer) return false
      }
      if (best.r1 <= prev.r0 || prev.r1 <= best.r0) {
        const g0 = Math.min(best.r1, prev.r1), g1 = Math.max(best.r0, prev.r0)
        const cLo = Math.min(best.c0, prev.c0), cHi = Math.max(best.c1, prev.c1)
        return sum(g0, g1, cLo, cHi) > 0
      }
      return false
    })
    if (separated) rooms.push(best)
  }

  rooms.splice(0, rooms.length, ...rooms.filter(room => !atMouth(room)))
  if (!rooms.length) return []

  // Sort pockets in Bai-IDS §6.6 order.
  if (op === '⿵' || op === '⿶') {
    rooms.splice(0, rooms.length, ...inLines(rooms, 'c0', 'c1', 'r0', 'r1'))
  } else if (op === '⿷' || op === '⿼') {
    rooms.splice(0, rooms.length, ...inLines(rooms, 'r0', 'r1', 'c0', 'c1'))
  } else {
    // ⿴: cluster into columns; for 3+ columns, center first, then left, then right (top to bottom within each column).
    /** @type {{ rooms: typeof rooms, c0: number, c1: number }[]} */
    const cols = []
    const byX = [...rooms].sort((a, b) => (a.c0 + a.c1) - (b.c0 + b.c1))
    for (const room of byX) {
      const col = cols.find(existing => {
        const overlap = Math.min(existing.c1, room.c1) - Math.max(existing.c0, room.c0)
        const minW = Math.min(existing.c1 - existing.c0, room.c1 - room.c0)
        return overlap >= minW * 0.3
      })
      if (col) {
        col.rooms.push(room)
        col.c0 = Math.min(col.c0, room.c0)
        col.c1 = Math.max(col.c1, room.c1)
      } else {
        cols.push({ rooms: [room], c0: room.c0, c1: room.c1 })
      }
    }
    for (const col of cols) col.rooms.sort((a, b) => (a.r0 + a.r1) - (b.r0 + b.r1))
    /** @type {typeof cols} */
    let orderedCols = cols
    if (cols.length >= 3) {
      const mid = Math.floor(cols.length / 2)
      orderedCols = [cols[mid], ...cols.slice(0, mid), ...cols.slice(mid + 1)]
    }
    rooms.length = 0
    for (const col of orderedCols) rooms.push(...col.rooms)
  }

  if (open) rooms.sort((a, b) => a.blocked - b.blocked)
  const w = (region[2] - region[0]) / size, h = (region[3] - region[1]) / size
  return rooms.map(r => [region[0] + r.c0 * w, region[3] - r.r1 * h, region[0] + r.c1 * w, region[3] - r.r0 * h])
}

/**
 * Parameterized indexed enclosure entry point for `⿴[k]`, `⿵[k]`, `⿶[k]`, `⿷[k]`, `⿼[k]`.
 * Returns placed parts, or `null` to fall back to standard enclosure layout.
 * @param {any} composer
 * @param {string} op
 * @param {any[]} children
 * @param {string | undefined} note
 * @param {number[]} region
 */
export function indexedEnclose(composer, op, children, note, region) {
  if (children.length !== 2 || !note || composer.partial) return null
  const index = parseEnclosureIndex(note)
  if (index === null) return null
  const outer = composer.enclosing(op, children, region)
  const rooms = indexedEnclosureRooms(composer, op, outer, region)
  if (!rooms.length) return null
  // When there is only one pocket and index is 0, keep the standard enclosure layout.
  if (index === 0 && rooms.length === 1) return null
  if (index >= rooms.length) return null
  const inner = composer.node(children[1], rooms[index])
  return [...outer, ...inner]
}
