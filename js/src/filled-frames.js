// Frames whose own strokes fill the room under their bar: 両 holds 山, 兩 a pair of 入. A part set
// into one with ⿵ needs that room, so the frame's own inside is raised and flattened under the bar
// and the part stands below it (⿵両林). `filled_frames.py` is the same in Python.

/** The frames, and whether the lowest stroke of the inside is a bar that keeps its thickness. */
export const FILLED_FRAMES = new Map([['両', true], ['兩', false], ['两', false], ['㒼', false], ['雨', false]])

/** The share of the height under the bar that the frame's own inside keeps. */
const INSIDE = 0.44
/** The space round the held part, in widths of the frame's leg, and its least share of the frame's width. */
const CLEAR = 0.55, LEAST_CLEAR = 0.03
/** How far from a leg's ink a point still belongs to the leg, as a share of the frame's width. */
const LEG = 0.012

/** The stretches of ink on the line at `at` across the rings: along x for axis 0, along y for axis 1.
 *  @param {ArrayLike<number>[]} rings @param {number} axis @param {number} at */
function runs(rings, axis, at) {
  const met = []
  for (const ring of rings) for (let i = 0, n = ring.length; i < n; i += 2) {
    const j = (i + 2) % n, a = ring[i + 1 - axis], b = ring[j + 1 - axis]
    if ((a <= at) === (b <= at)) continue
    met.push([ring[i + axis] + (at - a) * (ring[j + axis] - ring[i + axis]) / (b - a), a <= at ? 1 : -1])
  }
  met.sort((p, q) => p[0] - q[0] || p[1] - q[1])
  const out = []
  let wind = 0, from = 0
  for (const [x, way] of met) {
    if (!wind) from = x
    wind += way
    if (!wind && x > from) out.push([from, x])
  }
  return out
}

/**
 * How the inside of a filled frame is raised, read from the frame's ink: `rise(x, y, whole)` is how
 * far a point of its outlines moves up, `whole` for a point of an outline that is all inside
 * (`within`), and `room` the box left for the held part. Null where the ink shows no two legs under a
 * bar with something between them.
 * @param {ArrayLike<number>[]} rings The frame's outlines flattened, y up.
 * @param {boolean} barred Whether the inside ends in a bar that keeps its thickness.
 */
export function raisedInside(rings, barred) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const ring of rings) for (let i = 0; i < ring.length; i += 2) {
    x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i])
    y0 = Math.min(y0, ring[i + 1]); y1 = Math.max(y1, ring[i + 1])
  }
  const w = x1 - x0, h = y1 - y0
  if (!(w > 0 && h > 0)) return null
  const middle = runs(rings, 0, y0 + 0.3 * h)
  if (middle.length < 3) return null
  const left = middle[0], right = middle[middle.length - 1], leg = Math.min(left[1] - left[0], right[1] - right[0])
  // A line whose first or last ink is no leg (under a short leg) keeps the leg of the middle.
  const edges = (/** @type {number} */ y) => {
    const row = runs(rings, 0, y), first = row[0] ?? left, last = row[row.length - 1] ?? right
    return [first[0] < left[1] + 0.05 * w ? first[1] : left[1], last[1] > right[0] - 0.05 * w ? last[0] : right[0]]
  }
  // The bar's underside beside each leg: the ink there that reaches nearest to the leg's top.
  const under = (/** @type {number[]} */ side, /** @type {number} */ x) => {
    const stem = runs(rings, 1, (side[0] + side[1]) / 2).find(([a, b]) => a <= y0 + 0.3 * h && b >= y0 + 0.3 * h)
    if (!stem) return null
    const bars = runs(rings, 1, x).filter(run => run[1] > y0 + 0.4 * h)
    if (!bars.length) return null
    return bars.reduce((best, run) => Math.abs(run[1] - stem[1]) < Math.abs(best[1] - stem[1]) ? run : best)[0]
  }
  const xl = left[1] + 0.03 * w, xr = right[0] - 0.03 * w, barL = under(left, xl), barR = under(right, xr)
  if (barL === null || barR === null) return null
  const bar = (/** @type {number} */ x) => barL + (barR - barL) * (x - xl) / (xr - xl)
  const floor = y0, high = (barL + barR) / 2 - floor
  // The inner edge of each leg as a line through its narrowest place in the lower and the upper half:
  // a stroke of the inside that touches a leg does not count as part of it.
  const line = (/** @type {number} */ side) => {
    const [low, up] = [0.28, 0.6].map(from => {
      const at = Array.from({ length: 13 }, (_, k) => floor + high * (from + 0.025 * k)).map(y => [edges(y)[side], y])
      return at.reduce((best, now) => (side ? now[0] > best[0] : now[0] < best[0]) ? now : best)
    })
    return (/** @type {number} */ y) => low[0] + (up[0] - low[0]) * (y - low[1]) / (up[1] - low[1])
  }
  const legL = line(0), legR = line(1)
  // The hook: the ink joined to the right leg's foot, followed up line by line until only the leg is left.
  const step = high / 160, hook = []
  let reach = [[right[0], right[1]]]
  for (let k = 0; k < 64; k++) {
    const y = floor + step * (k + 0.5)
    const met = runs(rings, 0, y).filter(run => run[1] > right[0] - 0.3 * w && reach.some(r => run[0] <= r[1] && run[1] >= r[0]))
    const from = met.length ? met[0][0] : right[0]
    if (k > 12 && from > legR(y) - 0.02 * w) break
    hook.push(from)
    if (met.length) reach = met
  }
  const hookLeft = Math.min(...hook) - LEG * w, hookTop = floor + step * (hook.length + 1)
  const inside = (/** @type {number} */ x, /** @type {number} */ y) => {
    if (bar(x) - y <= 0.004 * h || x >= hookLeft && y <= hookTop) return false
    // A joint on the leg's edge moves with the stroke that meets the leg there: on one side of it the
    // line crosses the leg alone, on the other the leg and the stroke.
    if (y > hookTop + 0.03 * h) for (const near of [0.005, 0.01, 0.02]) {
      const [a, b] = edges(y - near * h), [c, d] = edges(y + near * h)
      if (Math.abs(a - c) > LEG * w && Math.abs(x - legL(y)) < LEG * w || Math.abs(b - d) > LEG * w && Math.abs(x - legR(y)) < LEG * w) return true
    }
    const [a, b] = edges(y - 0.002 * h), [c, d] = edges(y + 0.002 * h), loose = 0.02 * w
    return x > Math.min(Math.max(a, c) + LEG * w, legL(y) + loose) && x < Math.max(Math.min(b, d) - LEG * w, legR(y) - loose)
  }
  // An outline that hangs under the bar and never reaches the middle of a leg is all inside, though
  // its foot may touch the leg.
  const within = (/** @type {ArrayLike<number>} */ points) => {
    let top = -Infinity
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i], y = points[i + 1]
      if (y >= bar(x) || x <= legL(y) - 0.5 * leg || x >= legR(y) + 0.5 * leg) return false
      top = Math.max(top, y)
    }
    return top > floor + 0.4 * high
  }
  let deep = 0
  for (const ring of rings) for (let i = 0; i < ring.length; i += 2)
    if (inside(ring[i], ring[i + 1])) deep = Math.max(deep, bar(ring[i]) - ring[i + 1])
  const kept = INSIDE * high
  if (deep <= kept) return null
  let foot = 0
  if (barred) {
    // The bar is met midway between the frame's middle stroke and the stroke beside it.
    for (const x of [0.4, 0.6].map(at => left[1] + at * (right[0] - left[1]))) {
      const low = runs(rings, 1, x).filter(run => run[1] < bar(x) - 0.02 * h && bar(x) - run[1] < deep)
      if (low.length) foot = Math.max(foot, deep - (bar(x) - low[0][1]))
    }
    foot = Math.min(foot, 0.6 * kept)
  }
  const share = (kept - foot) / (deep - foot)
  const rise = (/** @type {number} */ x, /** @type {number} */ y, whole = false) => {
    if (!whole && !inside(x, y)) return 0
    const down = Math.max(0, bar(x) - y)
    return down > deep - foot ? deep - kept : down * (1 - share)
  }
  const clear = Math.max(CLEAR * leg, LEAST_CLEAR * w)
  const top = Math.min(barL, barR) - kept - clear
  // The room is the largest box under the inside: down to the hook, or beside it.
  let room = null, l = left[1], r = right[0]
  for (let k = 0; k <= 60; k++) {
    const y = top - (top - floor) * k / 60, at = Math.floor((y - floor) / step)
    l = Math.max(l, legL(y)); r = Math.min(r, legR(y), hook[Math.max(at, 0)] ?? Infinity)
    const box = [l + clear, y, r - clear, top], area = (box[2] - box[0]) * (top - y)
    if (box[2] > box[0] && (!room || area > (room[2] - room[0]) * (room[3] - room[1]))) room = box
  }
  return room && { rise, within, room }
}
