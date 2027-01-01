/** How Pen Writing seats its parts, after its font's own characters (`pen_fit.py`). */
import { derived, drawnBox, groupRings, mapped, targetFor, union } from './geometry.js'

/** The fonts' own triples (森 晶 轟 焱 毳 姦 犇 磊): the ink they cover, in the face every drawing starts
 *  from, and as shares of it the height of the lower pair, which spans it, and the most width of the
 *  narrower top. A part keeps its own proportions within `stretch`, the top within `topStretch`.
 *  @type {Record<string, { ink: number[], pair: number, top: number, overlap: number, topStretch: number, stretch: number, slack: number }>} */
export const TRIPLES = {
  'pen-writing': { ink: [57, -92, 942, 806], pair: 0.515, top: 0.84, overlap: 0.015, topStretch: 1.65, stretch: 1.3, slack: 0.45 },
  regular: { ink: [89, -56, 915, 800], pair: 0.52, top: 0.72, overlap: 0.02, topStretch: 1.6, stretch: 1.3, slack: 0.45 }
}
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
export function seatTriple(tree, out, face, whole, own, style = 'pen-writing') {
  const triple = TRIPLES[style]
  if (!isTriple(tree) || !out.length || out.length % 3 || out.some(p => p.cut || p.empty !== undefined)) return false
  // A bundled form has one weight, too thin at a third of the character: a cut of the same part that
  // takes weight stands in for it.
  const cut = out.length === 3 && out.find(p => !p.fixed)
  if (cut) for (const p of out) if (p.fixed)
    Object.assign(p, { part: cut.part, source: cut.source, native: cut.native, origin: cut.origin, fixed: false })
  const n = out.length / 3, [x0, y0, x1, y1] = mapped(triple.ink, whole, face)
  const w = own ? own[2] - own[0] : 1, h = own ? own[3] - own[1] : 1
  const tall = y1 - y0, low = triple.pair * tall, high = tall - low + triple.overlap * tall
  const middle = (x0 + x1) / 2, cell = (x1 - x0) / 2
  const top = Math.min(triple.top * (x1 - x0), w * high / h * triple.topStretch)
  const each = Math.min(cell - 4, w * low / h * triple.stretch), slack = (cell - each) * triple.slack
  const seats = [[middle - top / 2, y1 - high, middle + top / 2, y1],
    [x0 + slack, y0, x0 + slack + each, y0 + low], [x1 - slack - each, y0, x1 - slack, y0 + low]]
  seats.forEach((seat, i) => {
    const group = out.slice(i * n, i * n + n), from = union(group.map(drawnBox))
    // A flat part such as 一 is not drawn up to fill its seat.
    const kept = Math.min(seat[3] - seat[1], h * (seat[2] - seat[0]) / w * triple.stretch), at = (seat[1] + seat[3]) / 2
    const to = [seat[0], at - kept / 2, seat[2], at + kept / 2]
    for (const p of group) drawIn(p, mapped(drawnBox(p), from, to))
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

/** Draw a part in `box`, a mirrored one too. @param {any} p @param {number[]} box */
function drawIn(p, box) { p.target = targetFor(p, box) }
/** @param {any[]} group @param {number} axis */
const extent = (group, axis) => { const box = union(group.map(drawnBox)); return box[axis + 2] - box[axis] }
/** Move the edge of `group` on the `side` given (1 right or upper, -1 left or lower) outwards by `by`.
 *  @param {any[]} group @param {number} axis @param {number} side @param {number} by */
function reach(group, axis, side, by) {
  const from = union(group.map(drawnBox)), to = from.slice()
  if (side > 0) to[axis + 2] += by
  else to[axis] -= by
  for (const p of group) drawIn(p, mapped(drawnBox(p), from, to))
}
/** @param {any} p */
const loneUpright = p => p.part.contours.length === 1
  && p.source[3] - p.source[1] > 5 * (p.source[2] - p.source[0])

/** Whether the parts of a group stand one over another, none beside or across another. @param {any[]} group */
const isStack = group => group.map(drawnBox).every((p, i, boxes) => boxes.length > 1 && boxes.slice(i + 1).every(q =>
  Math.min(p[3], q[3]) - Math.max(p[1], q[1]) < 0.3 * Math.min(p[3] - p[1], q[3] - q[1])))

/** Whether a part is drawn mirrored along an axis. @param {any} p @param {number} axis */
const mirrored = (p, axis) => (p.flips ?? []).filter((/** @type {any} */ f) => axis ? f.y : f.x).length % 2 === 1

/** Whether a mirror over a whole row or stack draws `a`, its left or upper part, after `b`.
 *  @param {any[]} a @param {any[]} b @param {number} axis */
function turned(a, b, axis) {
  if (![...a, ...b].every(p => mirrored(p, axis))) return false
  const [p, q] = [a, b].map(group => { const box = union(group.map(drawnBox)); return box[axis] + box[axis + 2] })
  return axis === 0 ? p > q : p < q
}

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
    const sides = (axis === 0) !== turned(a, b, axis) ? [1, -1] : [-1, 1]
    let gap = inkGap(a, b)
    if (axis === 1 && b.length === 1 && loneUpright(b[0])) {
      if (gap > 0 && gap < JOIN.reach) reach(b, 1, sides[1], gap + JOIN.into)
      continue
    }
    for (let pass = 0; axis === 0 && gap < SEAM.tight && pass < 3; pass++) for (const [group, other, side] of /** @type {[any[], any[], number][]} */ ([[a, b, sides[0]], [b, a, sides[1]]])) {
      if (!isStack(group)) continue
      const each = group.map(p => inkGap([p], other)), near = Math.min(...each), i = each.indexOf(near)
      const rest = Math.min(...each.filter((_, k) => k !== i))
      if (rest - near < HOLE) continue
      reach([group[i]], 0, side, -Math.min(rest - near - 8, Math.max(SEAM.tight + 4 - near, 10), SEAM.change * extent([group[i]], 0)))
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
    /** @type {any} */
    const part = derived(p.part, p.part.contours.map((/** @type {any} */ c) => ({ ...c, light: level(c.light), heavy: level(c.heavy) })))
    // The contours keep their order, so the strokes named by them stay.
    if (p.part.strokes) part.strokes = p.part.strokes
    if (p.part.rigid) part.rigid = true
    p.part = part
  }
}

/** How many of the font's cuts of a part tell its width in a place, and the fewest that do. */
export const WITNESSES = { most: 24, least: 5 }
/** A row gives a part no more than this share of its width to reach its own. */
const YIELD = 0.08
/** How far the ink may be from the face's edges and still be brought to them, as a share of the face;
 *  and how far apart the heads and the feet of a row's halves stand at most, in font units. */
const LINES = { fill: 0.09, apart: 15, change: 0.1 }
/** The share of what stands under a top that the top is centred over. */
const UNDER = 0.2
/** @type {Record<string, number>} */
const AXES = { '⿰': 0, '⿲': 0, '⿱': 1, '⿳': 1 }

/** @typedef {{ node: any[], axis: number, groups: any[][] }} Level One row or stack and the parts of each operand. */

/** Whether the parts may move: none keeps a seat something else gave it, and none is laid across another.
 *  @param {any} tree @param {any[]} out @returns {boolean} */
export const movable = (tree, out) => !out.some(p => p.fixed || p.cut || p.sharedFrame || p.empty !== undefined) && !JSON.stringify(tree).includes('⿻')

/** The rows and stacks of a drawing, inner ones first, without those a mirror turns round; none where a leaf is not drawn as one part of its
 *  own, or the parts are not `movable`.
 *  @param {any} tree @param {any[]} out @returns {Level[]} */
export function levelsOf(tree, out) {
  if (!movable(tree, out)) return []
  /** @type {Level[]} */
  const levels = []
  let at = 0
  /** @param {any} node @returns {any[]} */
  const walk = node => {
    if (!Array.isArray(node)) return [out[at++]]
    const groups = node.slice(1).map(walk)
    if (Object.hasOwn(AXES, node[0])) levels.push({ node, axis: AXES[node[0]], groups })
    return groups.flat()
  }
  walk(tree)
  return at === out.length ? levels.filter(({ axis, groups }) => !turned(groups[0], groups[groups.length - 1], axis)) : []
}
const boxOf = (/** @type {any[]} */ group) => union(group.map(drawnBox))

/** Widen a part of a stack drawn narrower than its glyph, where the rest of the stack is much wider
 *  and no character of the font tells its width. @param {any} p @param {number[]} room */
function widen(p, room) {
  if (loneUpright(p)) return
  const [x0, y0, x1, y1] = drawnBox(p), wide = x1 - x0
  const squeezed = (y1 - y0) / (p.source[3] - p.source[1]) / (wide / (p.source[2] - p.source[0]))
  const left = x0 - room[0], right = room[2] - x1, slack = left + right
  if (squeezed < 1.15 || wide > 0.65 * (room[2] - room[0])) return
  const by = Math.min(0.2 * wide, wide * (squeezed - 1), 0.6 * slack)
  drawIn(p, [x0 - by * left / slack, y0, x1 + by * right / slack, y1])
}

/** Change the one part of a stack's group `i`, unless that brings it up against the part over or
 *  under it: 朩 narrowed between the legs of 其 stays between them.
 *  @param {any[][]} groups @param {number} i @param {() => void} change */
function clearly(groups, i, change) {
  const [p] = groups[i], was = p.target, beside = [groups[i - 1], groups[i + 1]].filter(Boolean)
  const gaps = beside.map(other => inkGap(groups[i], other))
  change()
  if (beside.some((other, k) => { const gap = inkGap(groups[i], other); return gap < SEAM.least && gap < gaps[k] })) p.target = was
}

/** Keep the width of each part within what the font's own characters give it in that place.
 *  @param {Level[]} levels
 *  @param {(part: string, op: string, index: number) => number[][]} own The [width, centre] of the part's
 *  cuts there, as shares of the row or stack they were cut from. */
export function ownWidths(levels, own) {
  for (const { node, axis, groups } of levels) {
    if (isTriple(node)) continue
    const frame = boxOf(groups.flat()), wide = frame[2] - frame[0]
    groups.forEach((group, i) => {
      if (Array.isArray(node[i + 1]) || group.length !== 1) return
      const [p] = group, cuts = own(node[i + 1], node[0], i)
      if (cuts.length < WITNESSES.least) {
        if (axis === 1) clearly(groups, i, () => widen(p, frame))
        return
      }
      const widths = cuts.map(cut => cut[0]).sort((a, b) => a - b)
      const at = (/** @type {number} */ f) => widths[Math.floor(f * (widths.length - 1) + 0.5)]
      const share = extent(group, 0) / wide
      // The learned width of a stacked part answers to what stands with it: only a clear miss is mended.
      const to = axis ? Math.max(0.9 * at(0.1), Math.min(at(0.9), share)) : Math.max(at(0.25), Math.min(at(0.75), share))
      if (Math.abs(to - share) < 0.02) return
      if (axis === 0) {
        if (groups.length !== 2) return
        const by = Math.max(-YIELD, Math.min(YIELD, to - share)) * wide
        reach(group, 0, i ? -1 : 1, by)
        reach(groups[1 - i], 0, i ? 1 : -1, -by)
        return
      }
      // The widest part of a stack is what the others are measured against.
      if (!groups.some((other, k) => k !== i && extent(other, 0) > 0.95 * wide)) return
      // A leaf is mirrored only with its whole stack: its place in it is mirrored too.
      const over = mirrored(p, 0), centres = cuts.map(cut => over ? 1 - cut[1] : cut[1]).sort((a, b) => a - b), half = to * wide / 2
      const x = Math.max(frame[0] + half, Math.min(frame[2] - half, frame[0] + wide * centres[centres.length >> 1]))
      clearly(groups, i, () => { const [, low, , high] = drawnBox(p); drawIn(p, [x - half, low, x + half, high]) })
    })
  }
}

/** Centre the top of a stack over the strokes right under it: 吅 over the bar of 厂, whose foot sweeps left.
 *  @param {Level[]} levels */
export function centreTops(levels) {
  for (const { node, axis, groups } of levels) {
    if (axis !== 1 || isTriple(node)) continue
    const [top, below] = groups, box = boxOf(top), frame = boxOf(groups.flat())
    if (box[2] - box[0] > 0.9 * (frame[2] - frame[0])) continue
    const [, y0, , y1] = boxOf(below), line = y1 - UNDER * (y1 - y0)
    let lo = Infinity, hi = -Infinity
    for (const [x, y] of samples(below)) if (y > line) {
      lo = Math.min(lo, x)
      hi = Math.max(hi, x)
    }
    // Only strokes wider than the top tell where its middle is.
    if (!(hi - lo >= box[2] - box[0])) continue
    const by = Math.max(frame[0] - box[0], Math.min(frame[2] - box[2], (lo + hi - box[0] - box[2]) / 2))
    for (const p of top) { const [x0, low, x1, high] = drawnBox(p); drawIn(p, [x0 + by, low, x1 + by, high]) }
  }
}

/** Under a cover each half of a row rises to it by itself. @param {Level[]} levels */
export function riseToCover(levels) {
  for (const { node, axis, groups } of levels) if (axis === 1 && !isTriple(node)) for (let i = 1; i < groups.length; i++) {
    const row = levels.find(level => level.node === node[i + 1])
    if (row?.axis === 0) {
      const cap = Math.max(boxOf(groups[i - 1])[1] - SEAM.aim[1], ...row.groups.map(g => boxOf(g)[3]))
      for (const half of row.groups) {
        const gap = inkGap(groups[i - 1], half), room = Math.max(0, cap - boxOf(half)[3])
        if (gap > SEAM.loose[1] && room > 0) reach(half, 1, 1, Math.min(gap - SEAM.aim[1], SEAM.change * extent(half, 1), room))
      }
    }
  }
}

/** Bring the ink of a row or a stack to the edges of the face, as the font's own characters stand.
 *  @param {any} tree @param {any[]} out @param {number[]} face */
export function fillFace(tree, out, face) {
  if (!Array.isArray(tree) || !Object.hasOwn(AXES, tree[0]) || out.length < 2 || !movable(tree, out)) return
  const box = boxOf(out)
  const to = box.map((v, i) => Math.abs(face[i] - v) <= LINES.fill * (face[i % 2 + 2] - face[i % 2]) ? face[i] : v)
  for (const p of out) drawIn(p, mapped(drawnBox(p), box, to))
}

/** Bring the heads and feet of two stacks side by side to common lines. @param {Level[]} levels */
export function settleLines(levels) {
  const root = levels.at(-1)
  if (root?.axis !== 0 || !root.groups.every(group => group.length > 1)) return
  for (const side of [-1, 1]) {
    const ends = root.groups.map(group => side * boxOf(group)[side < 0 ? 1 : 3]), line = Math.max(...ends)
    root.groups.forEach((group, i) => {
      const off = line - ends[i] - LINES.apart
      if (off > 0 && off < LINES.change * extent(group, 1)) reach(group, 1, side, off)
    })
  }
}
