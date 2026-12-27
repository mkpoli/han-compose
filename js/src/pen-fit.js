/** How Pen Writing seats its parts, after its font's own characters (`pen_fit.py`). */
import { derived, groupRings, mapped, union } from './geometry.js'

/** The font's own triples (森 晶 轟 焱 毳 姦 犇 磊), as shares of the face: the lower pair spans it, .465
 *  of its height, and the top is narrower. A part keeps its own proportions within `STRETCH`. */
const TRIPLE = { pair: 0.465, top: 0.8, overlap: 0.01, stretch: 1.3, slack: 0.45 }
/** The ink the font's full characters cover, in the face every drawing starts from. */
const INK = [57, -92, 942, 806]
/** The ink distance between neighbours, in font units: the font's own characters stand 7 to 53
 *  apart in nine of ten, 26 in a row and 24 in a stack in the middle. */
const SEAM = { least: 12, loose: [45, 36], aim: [32, 24], tight: 14, change: 0.12 }
/** Where a row stands tighter than `SEAM.tight` and one part of a stack in it reaches this much nearer
 *  the neighbour than the rest, that part alone is drawn in. */
const HOLE = 28
/** A lone upright this near what stands over it joins it, running this far into its stroke. */
const JOIN = { reach: 90, into: 14 }
/** The least a slope is worth restoring, over the part's width. */
const LEAN = 6
const FARTHEST = 400, CELL = 40

/** @param {any} node */
const keyed = node => JSON.stringify(node)
/** Whether `tree` is one part over a pair of the same part. @param {any} tree */
export const isTriple = tree => Array.isArray(tree) && tree.length === 3 && tree[0] === '⿱'
  && Array.isArray(tree[2]) && tree[2].length === 3 && tree[2][0] === '⿰'
  && keyed(tree[1]) === keyed(tree[2][1]) && keyed(tree[1]) === keyed(tree[2][2])

/** Seat the three groups of a triple as the font seats its own.
 *  @param {any} tree @param {any[]} out @param {number[]} face @param {number[]} whole
 *  @param {number[] | null} own The ink box of the part written alone. */
export function seatTriple(tree, out, face, whole, own) {
  if (!isTriple(tree) || !out.length || out.length % 3 || out.some(p => p.cut || p.empty !== undefined)) return false
  // A bundled form has one weight, too thin at a third of the character: a cut of the same part that
  // takes weight stands in for it.
  const cut = out.length === 3 && out.find(p => !p.fixed)
  if (cut) for (const p of out) if (p.fixed)
    Object.assign(p, { part: cut.part, source: cut.source, native: cut.native, origin: cut.origin, fixed: false })
  const n = out.length / 3, [x0, y0, x1, y1] = mapped(INK, whole, face)
  const w = own ? own[2] - own[0] : 1, h = own ? own[3] - own[1] : 1
  const tall = y1 - y0, low = TRIPLE.pair * tall, high = tall - low + TRIPLE.overlap * tall
  const middle = (x0 + x1) / 2, cell = (x1 - x0) / 2
  const wide = (/** @type {number} */ room, /** @type {number} */ height) => Math.min(room, w * height / h * TRIPLE.stretch)
  const top = wide(TRIPLE.top * (x1 - x0), high), each = wide(cell - 4, low), slack = (cell - each) * TRIPLE.slack
  const seats = [[middle - top / 2, y1 - high, middle + top / 2, y1],
    [x0 + slack, y0, x0 + slack + each, y0 + low], [x1 - slack - each, y0, x1 - slack, y0 + low]]
  seats.forEach((seat, i) => {
    const group = out.slice(i * n, i * n + n), from = union(group.map(p => p.target))
    // A flat part such as 一 is not drawn up to fill its seat.
    const kept = Math.min(seat[3] - seat[1], h * (seat[2] - seat[0]) / w * TRIPLE.stretch), at = (seat[1] + seat[3]) / 2
    const to = [seat[0], at - kept / 2, seat[2], at + kept / 2]
    for (const p of group) p.target = mapped(p.target, from, to)
  })
  return true
}

/** Points along the outlines of a group, no more than ten units apart. @param {any[]} group */
function samples(group) {
  /** @type {number[][]} */
  const out = []
  for (const ring of groupRings(group, 4)) for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length, x = ring[i], y = ring[i + 1], dx = ring[j] - x, dy = ring[j + 1] - y
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 10))
    for (let k = 0; k < n; k++) out.push([x + dx * k / n, y + dy * k / n])
  }
  return out
}

/** The least distance between the outlines of two groups. @param {any[]} a @param {any[]} b */
export function inkGap(a, b) {
  const cells = new Map(), at = (/** @type {number} */ i, /** @type {number} */ j) => i * 4096 + j
  for (const q of samples(b)) {
    const k = at(Math.floor(q[0] / CELL), Math.floor(q[1] / CELL)), held = cells.get(k)
    if (held) held.push(q)
    else cells.set(k, [q])
  }
  let best = FARTHEST
  for (const [x, y] of samples(a)) {
    const cx = Math.floor(x / CELL), cy = Math.floor(y / CELL)
    for (let r = 0; (r - 1) * CELL < best; r++) for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue
      for (const q of cells.get(at(cx + i, cy + j)) ?? []) best = Math.min(best, Math.hypot(x - q[0], y - q[1]))
    }
  }
  return best
}

/** @param {any[]} group @param {number} axis */
const extent = (group, axis) => { const box = union(group.map(p => p.target)); return box[axis + 2] - box[axis] }
/** Move the edge of `group` on the `side` given (1 right or upper, -1 left or lower) outwards by `by`.
 *  @param {any[]} group @param {number} axis @param {number} side @param {number} by */
function reach(group, axis, side, by) {
  const from = union(group.map(p => p.target)), to = from.slice()
  if (side > 0) to[axis + 2] += by
  else to[axis] -= by
  for (const p of group) p.target = mapped(p.target, from, to)
}
/** @param {any} p */
const loneUpright = p => p.part.contours.length === 1
  && p.source[3] - p.source[1] > 5 * (p.source[2] - p.source[0])

/** Whether the parts of a group stand one over another, none beside or across another. @param {any[]} group */
const isStack = group => group.length > 1 && group.every((p, i) => group.slice(i + 1).every(q =>
  Math.min(p.target[3], q.target[3]) - Math.max(p.target[1], q.target[1])
    < 0.3 * Math.min(p.target[3] - p.target[1], q.target[3] - q.target[1])))

/** Bring neighbours to the distance the font keeps: apart where they touch, together where a hole
 *  shows between them. The outer edges stay, so the character keeps its size.
 *  @param {any[][]} spaced @param {any[]} out */
export function settleSeams(spaced, out) {
  const drawn = new Map(out.map((p, i) => [p, i])), seen = new Set()
  for (const [axis, a, b] of spaced) {
    if (![...a, ...b].every((/** @type {any} */ p) => drawn.has(p) && !p.fixed && !p.cut && !p.sharedFrame && p.empty === undefined)) continue
    const key = [a, b].map(group => group.map((/** @type {any} */ p) => drawn.get(p)).join()).join('|')
    if (seen.has(key)) continue
    seen.add(key)
    const sides = axis === 0 ? [1, -1] : [-1, 1]
    let gap = inkGap(a, b)
    if (axis === 1 && b.length === 1 && loneUpright(b[0])) {
      if (gap > 0 && gap < JOIN.reach) reach(b, 1, 1, gap + JOIN.into)
      continue
    }
    if (axis === 0 && gap < SEAM.tight) for (const [group, other, side] of /** @type {[any[], any[], number][]} */ ([[a, b, 1], [b, a, -1]])) {
      if (!isStack(group)) continue
      const each = group.map(p => inkGap([p], other)), near = Math.min(...each), i = each.indexOf(near)
      const rest = Math.min(...each.filter((_, k) => k !== i))
      if (rest - near < HOLE) continue
      reach([group[i]], 0, side, -Math.min(rest - near - 8, SEAM.tight + 4 - near, 1.4 * SEAM.change * extent([group[i]], 0)))
      gap = inkGap(a, b)
    }
    const loose = SEAM.loose[axis], aim = SEAM.aim[axis]
    for (let pass = 0; pass < 3; pass++) {
      const want = gap > loose ? gap - aim : gap < SEAM.least ? gap - SEAM.least - 4 : 0
      if (!want) break
      const sizes = [a, b].map(group => extent(group, axis)), total = sizes[0] + sizes[1]
      for (const [i, group] of [a, b].entries()) {
        const most = SEAM.change * sizes[i], by = want * sizes[i] / total
        reach(group, axis, sides[i], Math.max(-most, Math.min(most, by)))
      }
      gap = inkGap(a, b)
    }
  }
}

/** The slope of a part's level bars in its own glyph, by their length, or null. @param {any} p */
function barSlope(p) {
  const wide = p.source[2] - p.source[0]
  /** @type {[number, number][]} */
  const runs = []
  for (const ring of groupRings([{ ...p, target: p.source, weight: [0, 0] }], 4)) for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length, dx = ring[j] - ring[i], dy = ring[j + 1] - ring[i + 1]
    if (Math.abs(dx) > 0.2 * wide && Math.abs(dy / dx) < 0.2) runs.push([dy / dx, Math.abs(dx)])
  }
  if (runs.length < 2) return null
  runs.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  let half = runs.reduce((sum, run) => sum + run[1], 0) / 2
  for (const [slope, length] of runs) if ((half -= length) <= 0) return slope
  return null
}

/** Keep the slope of the bars of a part drawn narrower than its glyph: narrowing alone steepens it.
 *  @param {any[]} out */
export function keepSlope(out) {
  for (const p of out) {
    if (p.fixed || p.cut || p.sharedFrame || p.flips?.length || p.empty !== undefined || !p.part?.contours?.length) continue
    const sx = (p.target[2] - p.target[0]) / Math.max(p.source[2] - p.source[0], 1)
    const sy = (p.target[3] - p.target[1]) / Math.max(p.source[3] - p.source[1], 1)
    if (!(sx > 0) || sy / sx < 1.2) continue
    const slope = barSlope(p)
    if (!slope) continue
    const lean = slope * (sx / sy - 1), middle = (p.source[0] + p.source[2]) / 2
    if (Math.abs(lean) * (p.target[2] - p.target[0]) < LEAN) continue
    const level = (/** @type {Float64Array} */ points) => Float64Array.from(points, (v, i) => i % 2 ? v + lean * (points[i - 1] - middle) : v)
    p.part = derived(p.part, p.part.contours.map((/** @type {any} */ c) => ({ ...c, light: level(c.light), heavy: level(c.heavy) })))
  }
}

/** Widen a part of a stack drawn narrower than its glyph, where the rest of the stack is much wider.
 *  @param {any[][]} spaced @param {any[]} out */
export function fillStacks(spaced, out) {
  const drawn = new Set(out), done = new Set()
  for (const [axis, a, b] of spaced) {
    if (axis !== 1 || ![...a, ...b].every((/** @type {any} */ p) => drawn.has(p) && !p.fixed && !p.cut && !p.sharedFrame)) continue
    const room = union([...a, ...b].map(p => p.target))
    for (const group of [a, b]) {
      const [p] = group
      if (group.length > 1 || done.has(p) || loneUpright(p)) continue
      const [x0, y0, x1, y1] = p.target, wide = x1 - x0
      const squeezed = (y1 - y0) / (p.source[3] - p.source[1]) / (wide / (p.source[2] - p.source[0]))
      const left = x0 - room[0], right = room[2] - x1, slack = left + right
      if (squeezed < 1.15 || wide > 0.85 * (room[2] - room[0])) continue
      done.add(p)
      const by = Math.min(0.2 * wide, wide * (squeezed - 1), 0.6 * slack)
      p.target = [x0 - by * left / slack, y0, x1 + by * right / slack, y1]
    }
  }
}
