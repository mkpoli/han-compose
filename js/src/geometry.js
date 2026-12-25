// @ts-nocheck: a port of han-compose's Python, kept line for line; its types are the arrays it reads.
// Outlines and masks as the composer reads them (han-compose `compose.py`): parts with their contours
// at weight 400 and the move to the heavy master, boxes as [x0, y0, x1, y1] in font units with y up,
// and masks filled by the nonzero rule at pixel centres. Pure functions over plain arrays.

export const EM = 1000
export const ASCENT = 880
export const EM_BOX = [0, ASCENT - EM, EM, ASCENT]

/** Python's `round`: halves go to the even neighbour. */
export function pyRound(x) {
  const r = Math.round(x)
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
const LOOKUP = new Uint8Array(128)
for (let i = 0; i < B64.length; i++) LOOKUP[B64.charCodeAt(i)] = i

/** Base64 to bytes, without `atob`, so it runs alike in browsers and in Bun. */
export function bytes(text) {
  const clean = text.replace(/=+$/, '')
  const out = new Uint8Array(Math.floor(clean.length * 3 / 4))
  let at = 0
  for (let i = 0; i < clean.length; i += 4) {
    const a = LOOKUP[clean.charCodeAt(i)], b = LOOKUP[clean.charCodeAt(i + 1)]
    const c = LOOKUP[clean.charCodeAt(i + 2)] ?? 0, d = LOOKUP[clean.charCodeAt(i + 3)] ?? 0
    const n = (a << 18) | (b << 12) | (c << 6) | d
    if (at < out.length) out[at++] = (n >> 16) & 255
    if (at < out.length) out[at++] = (n >> 8) & 255
    if (at < out.length) out[at++] = n & 255
  }
  return out
}

const int16 = text => { const b = bytes(text); return new Int16Array(b.buffer, b.byteOffset, b.length >> 1) }

/** Pen commands as `[op, n, implied]`: M, L, or Q with its point count, implied when the contour
 *  closes on an implied point (`Q<n>*`). */
export function commands(text) {
  const out = []
  for (const [, op, n, star] of text.matchAll(/([MLQC])(\d*)(\*?)/g)) out.push([op, op === 'C' ? 3 : op === 'Q' ? Number(n) : 1, star === '*'])
  return out
}

/** A contour's box over all its points, off-curve ones too, as the composer measures it. */
export function pointsBox(points) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i], y = points[i + 1]
    if (x < x0) x0 = x
    if (x > x1) x1 = x
    if (y < y0) y0 = y
    if (y > y1) y1 = y
  }
  return [x0, y0, x1, y1]
}

/** The way every part is drawn: clockwise in font units, y up (a negative signed area). The fonts
 *  the exports cut from mostly run that way, and the path fills with the nonzero rule, so parts
 *  wound alike add their ink where they overlap and one wound the other way subtracts it. */
export const WINDING = -1

/**
 * A part from contours `{ ops, light, heavy, width }`: its box from the light points. `reverse`
 * marks contours that run against `WINDING`, as `wound` finds them.
 * @param {any[]} contours
 * @param {number[]} [box]
 * @param {boolean} [reverse]
 */
export function makePart(contours, box, reverse = false) {
  if (!box) {
    box = [Infinity, Infinity, -Infinity, -Infinity]
    for (const c of contours) {
      const b = pointsBox(c.light)
      box = [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])]
    }
  }
  const part = { contours, box }
  if (reverse) part.reverse = true
  return part
}

/** A contour's signed area, y up; its sign is its winding. */
const signedArea = flat => {
  let sum = 0
  for (let i = 0, n = flat.length; i < n; i += 2) {
    const j = (i + 2) % n
    sum += flat[i] * flat[j + 1] - flat[j] * flat[i + 1]
  }
  return sum / 2
}

/** The winding of the contour enclosing the most ink: `pointLists` are flat [x, y, …] arrays. */
export function windingOf(pointLists) {
  let best = 0, sign = 0
  for (const flat of pointLists) {
    const a = Math.abs(signedArea(flat))
    if (a > best) { best = a; sign = Math.sign(signedArea(flat)) }
  }
  return sign
}

/** `part` marked to be drawn backwards when its outermost contour runs against `WINDING`; mark it
 *  where the part is made. A cut or split piece keeps the mark through `derived`, so a glyph's
 *  counters stay opposite its own outline. */
export function wound(part) {
  const sign = windingOf(part.contours.map(c => c.light))
  return sign !== 0 && sign !== WINDING ? { ...part, reverse: true } : part
}

/** A glyph's ink box: its strokes can reach past its placement box, and inside a cell that overflow
 *  runs into the next cell, so a cell fits the ink. @param {any} part */
export const tightBox = part => {
  const box = part.contours.reduce((b, c) => union([b, pointsBox(c.light)]), [Infinity, Infinity, -Infinity, -Infinity])
  return Number.isFinite(box[0]) ? box : part.box
}

/** A part made of `contours` taken from `from` (a cut, a split, a stroke group): drawn the way
 *  `from` is drawn. */
export function derived(from, contours, box) {
  const part = makePart(contours, box)
  if (from.reverse) part.reverse = true
  return part
}

// A complete native stroke remains addressable after its contours are renumbered.
export function cutContours(glyph, indices, box = undefined) {
  const part = derived(glyph, indices.map(i => glyph.contours[i]), box)
  const strokes = (glyph.strokes ?? [])
    .filter(([, contours]) => contours.every(i => indices.includes(i)))
    .map(([id, contours]) => [id, contours.map(i => indices.indexOf(i))])
  if (strokes.length) part.strokes = strokes
  return part
}

// Join sections of the original contour along the boundaries of adjacent components.
// Each triple names a contour and two pen commands. Start at the endpoint of the
// first command, then copy the curves through the last, in both weight masters.
export function contourSections(contours, ...sections) {
  const ops = [], light = [], heavy = []
  for (const [index, start, end] of sections) {
    const c = contours[index]
    let offset = 0
    for (let i = 0; i <= end; i++) {
      const n = 2 * c.ops[i][1]
      if (i === start) {
        ops.push([ops.length ? 'L' : 'M', 1, false])
        light.push(...c.light.slice(offset + n - 2, offset + n))
        heavy.push(...c.heavy.slice(offset + n - 2, offset + n))
      } else if (i > start) {
        ops.push(c.ops[i])
        light.push(...c.light.slice(offset, offset + n))
        heavy.push(...c.heavy.slice(offset, offset + n))
      }
      offset += n
    }
  }
  const { width, scaled, foreign, kindred } = contours[0]
  return { ops, light: Float64Array.from(light), heavy: Float64Array.from(heavy), width, scaled, foreign, kindred }
}


// A loop no wider than this many units is a slip of the outline, and one whose heavy points stand
// further apart than the second draws as a spur at any weight but the light master's.
const KINK = 4, KINK_SPREAD = 12

/** The point where the line through `p` along `u` meets the line through `q` along `v`, or null where
 *  they run within about 10° of each other. */
function crossing(p, u, q, v) {
  const det = u[0] * v[1] - u[1] * v[0]
  if (Math.abs(det) < 0.17 * Math.hypot(...u) * Math.hypot(...v)) return null
  const t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / det
  return [p[0] + t * u[0], p[1] + t * u[1]]
}

/** Gathers each tiny loop a contour makes at a corner onto the corner, in both weight masters. The
 *  heavy master moves every point along its own normal, and in a loop those point every way: 扣 in
 *  woodblock turns through 2 units at the top of 口, which are 70 in the heavy master. The points stay
 *  in place in the list, as cuts name them by number. */
function closeKinks(ops, light, heavy) {
  const ends = []
  let at = 0
  for (const [op, n] of ops) { at += n; if (n) ends.push([op, at - 1]) }
  const point = (points, i) => [points[2 * i], points[2 * i + 1]]
  const apart = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1])
  const size = light.length / 2
  for (let a = 0; a < ends.length - 2; a++) {
    const first = ends[a][1], corner = point(light, first)
    let e = a
    while (e + 1 < ends.length && ends[e + 1][0] === 'L' && apart(corner, point(light, ends[e + 1][1])) < KINK) e++
    while (e > a + 1 && apart(corner, point(light, ends[e][1])) > 1) e--
    if (e < a + 2) continue
    const last = ends[e][1], loop = []
    for (let i = first; i <= last; i++) loop.push(i)
    // A loop is taken whole or left whole, so the search goes on after it either way.
    a = e
    if (!loop.some(i => loop.some(k => apart(point(heavy, i), point(heavy, k)) > KINK_SPREAD))) continue
    // The edges into and out of the corner run from the nearest points standing off it. A point on the
    // corner itself, as where the contour closes on its first point, is gathered with the loop.
    const off = (from, step) => {
      let i = (from + step + size) % size
      while (i !== from && !loop.includes(i) && apart(point(light, i), point(light, from)) < 1e-6) { loop.push(i); i = (i + step + size) % size }
      return i
    }
    const before = off(first, -1), after = off(last, 1)
    if (loop.includes(before) || loop.includes(after)) continue
    // A loop running through the contour's start is seen here only in part.
    if ((before > first && apart(point(light, before), corner) < KINK) || (after < last && apart(point(light, after), corner) < KINK)) continue
    const way = (i, k) => { const p = point(light, i), q = point(light, k); return [q[0] - p[0], q[1] - p[1]] }
    const met = crossing(point(heavy, before), way(before, first), point(heavy, after), way(last, after))
    const reach = 2 * Math.max(apart(point(light, before), point(heavy, before)), apart(point(light, after), point(heavy, after)))
    if (!met || apart(met, corner) > reach) continue
    for (const i of loop) {
      light[2 * i] = corner[0]; light[2 * i + 1] = corner[1]
      heavy[2 * i] = met[0]; heavy[2 * i + 1] = met[1]
    }
  }
}

/** A part record of the export (`b`, `p`, `w`) read as a part, decoded once. */
export function partOf(record, quant = 4) {
  if (record._part) return record._part
  const width = record.w ?? null
  // A fallback's glyph: of another design than the style's font (`f`), or of the same (`k`).
  const from = record.f === 1 ? { foreign: true } : record.k === 1 ? { kindred: true } : null
  const contours = record.p.map(([ops, light, delta]) => {
    const cmds = commands(ops), lo = int16(light), d = int16(delta)
    const l = new Float64Array(lo.length), h = new Float64Array(lo.length)
    for (let i = 0; i < lo.length; i++) { l[i] = lo[i] / quant; h[i] = (lo[i] + d[i]) / quant }
    // A contour whose light master repeats its first point as its last closes there; the heavy master
    // of the serif and Kaisho exports does not, so interpolating toward it tears the contour open.
    // One closing on an implied point starts on a control point instead, so it is left alone.
    const n = l.length
    if (n >= 4 && !cmds.at(-1)[2] && l[0] === l[n - 2] && l[1] === l[n - 1]) { h[0] = h[n - 2]; h[1] = h[n - 1] }
    closeKinks(cmds, l, h)
    return { ops: cmds, light: l, heavy: h, width, ...from }
  })
  const part = wound(makePart(contours, record.b.slice()))
  if (record.fixed) part.fixed = true
  if (record.sg) part.strokes = record.sg
  Object.defineProperty(record, '_part', { value: part, enumerable: false })
  return part
}

/** A contour as `['M' | 'L' | 'Q', points]` segments, TrueType's implied on-curve points made explicit
 *  (`compose._segments`); points are [x, y] pairs. */
export function segments(ops, points) {
  const out = []
  let at = 0
  for (const [op, n, implied] of ops) {
    let pts = []
    for (let k = 0; k < n; k++) pts.push([points[2 * (at + k)], points[2 * (at + k) + 1]])
    at += n
    if (op === 'M') out.push(['M', [pts[0]]])
    else if (op === 'L') out.push(['L', [pts[0]]])
    else if (op === 'C') out.push(['C', pts])
    else {
      if (implied) {
        const start = [(pts.at(-1)[0] + pts[0][0]) / 2, (pts.at(-1)[1] + pts[0][1]) / 2]
        out.push(['M', [start]])
        pts = [...pts, start]
      }
      const offs = pts.slice(0, -1), end = pts.at(-1)
      offs.forEach((off, k) => out.push(['Q', [off, k + 1 < offs.length ? [(off[0] + offs[k + 1][0]) / 2, (off[1] + offs[k + 1][1]) / 2] : end]]))
    }
  }
  return out
}

/** Contours flattened into closed polygons (`compose._rings`), each a flat [x, y, …] array. */
export function rings(contours, points, steps = 6) {
  const out = []
  contours.forEach((contour, k) => {
    const ring = []
    let last = null
    for (const [kind, seg] of segments(contour.ops, points[k])) {
      if (kind === 'C') {
        const [one, two, on] = seg
        for (let s = 1; s <= steps; s++) {
          const t = s / steps, u = 1 - t
          ring.push(u * u * u * last[0] + 3 * u * u * t * one[0] + 3 * u * t * t * two[0] + t * t * t * on[0],
            u * u * u * last[1] + 3 * u * u * t * one[1] + 3 * u * t * t * two[1] + t * t * t * on[1])
        }
        last = on
        continue
      }
      if (kind !== 'Q') { last = seg[0]; ring.push(last[0], last[1]); continue }
      const [off, on] = seg
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, u = 1 - t
        ring.push(u * u * last[0] + 2 * u * t * off[0] + t * t * on[0], u * u * last[1] + 2 * u * t * off[1] + t * t * on[1])
      }
      last = on
    }
    if (ring.length >= 6) out.push(ring)
  })
  return out
}

let fillDelta = new Int32Array(0)
let fillActive = new Uint8Array(0)

/**
 * A size × size mask of `box` (y up), row 0 at the top, filled by the nonzero rule at pixel centres
 * (`compose.fill`): a Uint8Array of 0 and 1.
 */
export function fill(polys, size, box) {
  const [x0, y0, x1, y1] = box
  const mask = new Uint8Array(size * size)
  if (!polys.length || !(size > 0)) return mask
  const dx = (x1 - x0) / size, dy = (y1 - y0) / size
  if (!(dx > 0 && dy > 0)) return mask
  const stride = size + 1
  if (fillDelta.length < size * stride) fillDelta = new Int32Array(size * stride)
  if (fillActive.length < size) fillActive = new Uint8Array(size)
  // Per edge, visit only the scanline centres it crosses; each adds its direction to the winding right of it.
  for (const ring of polys) {
    const n = ring.length / 2
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      const ax = ring[2 * i], ay = ring[2 * i + 1], bx = ring[2 * j], by = ring[2 * j + 1]
      if (ay === by) continue
      const up = ay < by
      const ymin = up ? ay : by, ymax = up ? by : ay
      const r0 = Math.max(0, Math.floor((y1 - ymax) / dy - 0.5))
      const r1 = Math.min(size - 1, Math.ceil((y1 - ymin) / dy - 0.5))
      if (r0 > r1) continue
      const dir = up ? 1 : -1
      for (let row = r0; row <= r1; row++) {
        const y = y1 - (row + 0.5) * dy
        if (up ? !(ay <= y && by > y) : !(ay > y && by <= y)) continue
        const x = ax + (y - ay) * (bx - ax) / (by - ay)
        // The pixel centres at or left of x: the first one right of it starts the run.
        let k = Math.floor((x - x0) / dx - 0.5) + 1
        if (k < 0) k = 0
        if (k > size) k = size
        // Centres exactly on x count as left of it.
        while (k < size && x0 + (k + 0.5) * dx <= x) k++
        while (k > 0 && x0 + (k - 0.5) * dx > x) k--
        fillDelta[row * stride + k] += dir
        fillActive[row] = 1
      }
    }
  }
  for (let row = 0; row < size; row++) {
    if (!fillActive[row]) continue
    fillActive[row] = 0
    let w = 0
    const dbase = row * stride, mbase = row * size
    for (let c = 0; c < size; c++) {
      w += fillDelta[dbase + c]
      fillDelta[dbase + c] = 0
      if (w !== 0) mask[mbase + c] = 1
    }
    fillDelta[dbase + size] = 0
  }
  return mask
}

/** A mask grown by `by` pixels along rows and columns (`_grown_mask`). */
export function grown(mask, size, by) {
  let m = mask
  for (let s = 0; s < by; s++) {
    const g = m.slice()
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (!m[r * size + c]) continue
      if (r > 0) g[(r - 1) * size + c] = 1
      if (r + 1 < size) g[(r + 1) * size + c] = 1
      if (c > 0) g[r * size + c - 1] = 1
      if (c + 1 < size) g[r * size + c + 1] = 1
    }
    m = g
  }
  return m
}

export const count = mask => { let n = 0; for (let i = 0; i < mask.length; i++) n += mask[i]; return n }

/** A part's light ink stretched to fill a size × size square (`_square`). */
export const square = (part, size) => fill(rings(part.contours, part.contours.map(c => c.light), 2), size, part.box)

/** A part's outline length (`Composer.ink` of a part): the polygon through all its light points. */
export function partInk(part) {
  if (part._ink !== undefined) return part._ink
  let total = 0
  for (const c of part.contours) {
    const a = c.light, n = a.length / 2
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n
      total += Math.hypot(a[2 * j] - a[2 * i], a[2 * j + 1] - a[2 * i + 1])
    }
  }
  Object.defineProperty(part, '_ink', { value: total, enumerable: false })
  return total
}

export const area = b => Math.max(b[2] - b[0], 0) * Math.max(b[3] - b[1], 0)
export const union = boxes => [Math.min(...boxes.map(b => b[0])), Math.min(...boxes.map(b => b[1])),
  Math.max(...boxes.map(b => b[2])), Math.max(...boxes.map(b => b[3]))]

/** `box`, drawn within `frame`, carried into `region` in proportion. */
export function mapped(box, frame, region) {
  const sx = (region[2] - region[0]) / Math.max(frame[2] - frame[0], 1)
  const sy = (region[3] - region[1]) / Math.max(frame[3] - frame[1], 1)
  return [region[0] + (box[0] - frame[0]) * sx, region[1] + (box[1] - frame[1]) * sy,
    region[0] + (box[2] - frame[0]) * sx, region[1] + (box[3] - frame[1]) * sy]
}

/** How much a part from `source` changes its proportions in `target`. */
export function stretchOf(source, target) {
  const sx = (target[2] - target[0]) / Math.max(source[2] - source[0], 1)
  const sy = (target[3] - target[1]) / Math.max(source[3] - source[1], 1)
  return Math.max(sx / sy, sy / sx)
}

export const centre = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]

/** `target` narrowed about its centre so a part from `source` changes its proportions by at most `stretch`. */
export function fitted(source, target, stretch) {
  const sx = (target[2] - target[0]) / Math.max(source[2] - source[0], 1)
  const sy = (target[3] - target[1]) / Math.max(source[3] - source[1], 1)
  let [x0, y0, x1, y1] = target
  if (sx > sy * stretch) {
    const half = sy * stretch * (source[2] - source[0]) / 2, middle = (x0 + x1) / 2
    x0 = middle - half; x1 = middle + half
  } else if (sy > sx * stretch) {
    const half = sx * stretch * (source[3] - source[1]) / 2, middle = (y0 + y1) / 2
    y0 = middle - half; y1 = middle + half
  }
  return [x0, y0, x1, y1]
}

/** `box` scaled by `share` about its centre. */
export function shrunk(box, share) {
  const cx = (box[0] + box[2]) / 2, cy = (box[1] + box[3]) / 2
  const hw = (box[2] - box[0]) * share / 2, hh = (box[3] - box[1]) * share / 2
  return [cx - hw, cy - hh, cx + hw, cy + hh]
}

/** The share of `box` lying inside `room`. */
export function within(box, room) {
  const w = Math.max(0, Math.min(box[2], room[2]) - Math.max(box[0], room[0]))
  const h = Math.max(0, Math.min(box[3], room[3]) - Math.max(box[1], room[1]))
  return w * h / Math.max((box[2] - box[0]) * (box[3] - box[1]), 1)
}

/** A placed part: `part` drawn into `target` from `source`, moved `weight` of the way to the heavy
 *  master along x and y; `native` is the outline length of the glyph it was drawn in. `flips` mirror
 *  it in turn, each about its point along x, y or both (⿾ ⿿); `cut` marks a part taken away (㇯). */
export const placed = (part, source, target, native, origin, weight = [0, 0]) => ({ part, source, target, weight, native, origin })

export const scaleOf = p => [(p.target[2] - p.target[0]) / Math.max(p.source[2] - p.source[0], 1),
  (p.target[3] - p.target[1]) / Math.max(p.source[3] - p.source[1], 1)]

/** A placed part's target box as drawn, after its `flips`. */
export function drawnBox(p) {
  let [x0, y0, x1, y1] = p.target
  for (const f of p.flips ?? []) {
    if (f.x) [x0, x1] = [2 * f.about[0] - x1, 2 * f.about[0] - x0]
    if (f.y) [y0, y1] = [2 * f.about[1] - y1, 2 * f.about[1] - y0]
  }
  return [x0, y0, x1, y1]
}

/** The `target` a placed part needs to be drawn in `box`: `drawnBox` read backwards, so a caller
 *  that measures and moves parts as drawn also places a mirrored one where it means to. */
export function targetFor(p, box) {
  let [x0, y0, x1, y1] = box
  for (const f of [...p.flips ?? []].reverse()) {
    if (f.x) [x0, x1] = [2 * f.about[0] - x1, 2 * f.about[0] - x0]
    if (f.y) [y0, y1] = [2 * f.about[1] - y1, 2 * f.about[1] - y0]
  }
  return [x0, y0, x1, y1]
}

/** A placed part's contours as drawn: flat [x, y, …] arrays in font units, y up. */
export function drawnContours(p) {
  // Deferred leaves carry tight editor boxes. Drawing with the original host transform
  // keeps the very same rounded curve coordinates along their shared boundaries.
  const host = p.hostPlacement
  const hostBox = host && mapped(p.source, host.source, host.target)
  const frame = hostBox?.every((edge, i) => edge === p.target[i]) ? host : p
  const [sx, sy] = scaleOf(frame)
  const cx = (frame.source[0] + frame.source[2]) / 2, cy = (frame.source[1] + frame.source[3]) / 2
  const gx = (frame.target[0] + frame.target[2]) / 2, gy = (frame.target[1] + frame.target[3]) / 2
  const [wx, wy] = p.weight
  return p.part.contours.map(c => {
    const out = new Float64Array(c.light.length)
    for (let i = 0; i < out.length; i += 2) {
      let x = (c.light[i] + (c.heavy[i] - c.light[i]) * wx - cx) * sx + gx
      let y = (c.light[i + 1] + (c.heavy[i + 1] - c.light[i + 1]) * wy - cy) * sy + gy
      for (const f of p.flips ?? []) {
        if (f.x) x = 2 * f.about[0] - x
        if (f.y) y = 2 * f.about[1] - y
      }
      out[i] = x; out[i + 1] = y
    }
    return out
  })
}

/** The rings of a group of placed parts, for masks, wound as `svgPath` draws them. */
export const groupRings = (group, steps = 6) => group.flatMap(p => {
  const ring_ = rings(p.part.contours, drawnContours(p), steps)
  return runsBack(p) ? ring_.map(ring => {
    const reversed = []
    for (let i = ring.length - 2; i >= 0; i -= 2) reversed.push(ring[i], ring[i + 1])
    return reversed
  }) : ring_
})

/** A size × size mask of the em, the parts filled and joined (`compose.raster`). */
export function raster(group, size = 96) {
  const mask = new Uint8Array(size * size)
  for (const p of group) {
    const m = fill(groupRings([p]), size, EM_BOX)
    for (let i = 0; i < m.length; i++) mask[i] |= m[i]
  }
  return mask
}

const num = v => { const s = v.toFixed(1); return s === '-0.0' ? '0.0' : s }

/** Whether a part's flips turn its contours the other way round: one mirror reverses their winding,
 *  a mirror in both axes does not. */
const turnsOver = p => (p.flips ?? []).reduce((odd, f) => odd !== (Boolean(f.x) !== Boolean(f.y)), false)

/** Whether a placed part's contours, as drawn, run against `WINDING`: the part was marked at its
 *  source, and its flips turn them over once more. */
export const runsBack = p => Boolean(p.part.reverse) !== turnsOver(p)

/** A contour's segments drawn the other way round: the same outline, wound as the glyph was drawn. */
export function backwards(segs) {
  const ends = segs.map(([kind, pts]) => (kind === 'C' ? pts[2] : kind === 'Q' ? pts[1] : pts[0]))
  const out = [['M', [ends[0]]], ['L', [ends.at(-1)]]]
  for (let i = segs.length - 1; i > 0; i--) {
    const [kind, pts] = segs[i]
    if (kind === 'C') out.push(['C', [pts[1], pts[0], ends[i - 1]]])
    else if (kind === 'Q') out.push(['Q', [pts[0], ends[i - 1]]])
    else out.push(['L', [ends[i - 1]]])
  }
  return out
}

/** Preserve the Bezier outlines of several placed pieces as one editable IDS operand.
 * @param {any[]} pieces @param {string} origin */
export function joinedDrawing(pieces, origin) {
  const contours = []
  for (const piece of pieces) {
    const drawn = drawnContours(piece)
    for (const [i, contour] of piece.part.contours.entries()) {
      const path = segments(contour.ops, drawn[i])
      const ordered = runsBack(piece) ? backwards(path) : path
      const light = Float64Array.from(ordered.flatMap(([, points]) => points.flat()))
      contours.push({ ops: ordered.map(([kind, points]) => [kind, points.length]), light, heavy: light, width: null })
    }
  }
  const combined = makePart(contours)
  return { ...placed(combined, combined.box, combined.box, partInk(combined), origin), fixed: true }
}

/** Placed parts as one SVG path in a 1000 × 1000 box, y down from the em's top (`compose.svg_path`);
 *  fill it with the nonzero rule. A part whose source runs the other way, or whose flip turns it
 *  over, is drawn backwards as a whole, so overlapping ink adds up and its counters stay holes. */
export function svgPath(group) {
  const out = []
  for (const p of group) {
    const drawn = drawnContours(p)
    const over = runsBack(p)
    p.part.contours.forEach((contour, k) => {
      const segs = segments(contour.ops, drawn[k])
      for (const [kind, pts] of over ? backwards(segs) : segs) out.push(kind + pts.map(q => `${num(q[0])} ${num(ASCENT - q[1])}`).join(' '))
      out.push('Z')
    })
  }
  return out.join('')
}

/** An SVG path of M, L, Q, C and Z commands (absolute, as `svgPath` writes it) read back as rings in
 *  font units, y up, its curves flattened in `steps`. */
export function pathRings(d, steps = 6) {
  const out = []
  let ring = [], last = null
  const close = () => { if (ring.length >= 6) out.push(ring); ring = [] }
  for (const [, kind, args] of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const v = args.trim() ? args.trim().split(/[\s,]+/).map(Number) : []
    if (kind === 'Z') { close(); continue }
    if (kind === 'M') { close(); last = [v[0], ASCENT - v[1]]; ring.push(...last); continue }
    if (kind === 'L') { last = [v[0], ASCENT - v[1]]; ring.push(...last); continue }
    const point = at => [v[at], ASCENT - v[at + 1]]
    if (kind === 'C') {
      const c1 = point(0), c2 = point(2), end = point(4)
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, u = 1 - t
        ring.push(u*u*u*last[0] + 3*u*u*t*c1[0] + 3*u*t*t*c2[0] + t*t*t*end[0],
          u*u*u*last[1] + 3*u*u*t*c1[1] + 3*u*t*t*c2[1] + t*t*t*end[1])
      }
      last = end
    } else {
      const off = point(0), on = point(2)
      for (let s = 1; s <= steps; s++) {
        const t = s / steps, u = 1 - t
        ring.push(u * u * last[0] + 2 * u * t * off[0] + t * t * on[0], u * u * last[1] + 2 * u * t * off[1] + t * t * on[1])
      }
      last = on
    }
  }
  close()
  return out
}

/** The mask of an SVG path over the em at `size` px. */
export const pathMask = (d, size = 96) => fill(pathRings(d), size, EM_BOX)

/** Overlap of two masks over their union; 1 when both are empty. */
export function iou(a, b) {
  let both = 0, either = 0
  for (let i = 0; i < a.length; i++) { both += a[i] & b[i]; either += a[i] | b[i] }
  return either ? both / either : 1
}
