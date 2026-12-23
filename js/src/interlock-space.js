// @ts-check
// Interlock-preserving vertical spacing for learned concave-top stacks (such as 券, 眷, 卷, 春,
// 奏, 秦, 分, 豢, 奉, 全, 奈): when the learned layout already tucks the bottom operand deep inside
// the top operand's vertical span (`boxB[3] - boxA[1] >= threshold`), preserve that interlock
// instead of letting 1D column facing() + apart() push them apart. If the bottom operand's first
// stroke is a wide top horizontal bar or slanted top stroke flanked by the top operand's arch legs
// (whether a separate contour or welded into a single outline like serif 豕 in 豢), clamp the
// protruding side(s) to fit the arch opening, then resolve any remaining 2D ink weld rigidly.
import { EM_BOX, fill, groupRings, pointsBox, union } from './geometry.js'
import { firstStrokeTrims } from './component-forms.js'

const GRID_SIZE = 128
const RAW_OVERLAP_TOL = 0.0005
const CLEAR_OVERLAP_TOL = 0.055
const DOWN_SHIFTS = [0, -10, -20, -30, -45, -60]
const NARROW_SCALES = [1.0, 0.95, 0.90]
const ONE_SIDED_SCALES = [1.0, 0.95]
const ONE_SIDED_SHIFTS = [0, -10, -20]
// A part kept centred between two sweeps narrows further before it is lowered, as 豕 does in 豢.
const CENTRED_SCALES = [1.0, 0.95, 0.90, 0.85, 0.80]
const CENTRED_ONE_SIDED_SCALES = [1.0, 0.95, 0.90]
/** How far what an arch holds may stray from its own proportions, either way: it is narrowed until it is
 *  `HELD_ASPECT` as wide for its height as its own outline, and, as Pen draws 馬 in 騫 and 日 in 春,
 *  lowered onto its foot until it is `1 / HELD_ASPECT` as wide. */
const HELD_ASPECT = 0.8
/** The shares of its height what an arch holds is lowered by, onto its foot, where it cannot narrow. */
const HELD_LOWERINGS = [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4]
/** What narrowing what an arch holds costs against lowering it by a share of its height. */
const HELD_NARROWING = 4
/** The heights, as shares of its own, an arch is drawn at to raise its feet over what it holds, as Pen
 *  draws 𡗗 over 臼 in 舂 and 龹 over 馬 in 駦; and what each share it gives up costs against a share
 *  of lowering. */
const ARCH_HEIGHTS = [0.95, 0.9, 0.85, 0.8, 0.75, 0.7]
const ARCH_SHORTENING = 0.5

/**
 * Whether a placed part can safely undergo rigid target-box repositioning. A `fixed` part can: the
 * mark settles its stroke weight, and ordinary spacing moves its target as well.
 * @param {any} p
 */
function isMovablePart(p) {
  if (!p || p.cut || p.flips?.length) return false
  const [tx0, ty0, tx1, ty1] = p.target
  return tx1 > tx0 && ty1 > ty0
}

/**
 * Dilate a binary `size x size` raster mask by `radius` cells (Chebyshev neighborhood) so
 * near-touches within `FACING_LEAST` are detected alongside direct ink welds.
 * @param {Uint8Array} mask
 * @param {number} size
 * @param {number} radius
 */
function dilateMask(mask, size, radius) {
  if (radius <= 0) return mask
  const out = new Uint8Array(mask.length)
  for (let r = 0; r < size; r++) {
    const r0 = Math.max(0, r - radius), r1 = Math.min(size - 1, r + radius)
    for (let c = 0; c < size; c++) {
      if (!mask[r * size + c]) continue
      const c0 = Math.max(0, c - radius), c1 = Math.min(size - 1, c + radius)
      for (let rr = r0; rr <= r1; rr++) {
        const base = rr * size
        for (let cc = c0; cc <= c1; cc++) out[base + cc] = 1
      }
    }
  }
  return out
}

/**
 * Measure both raw 2D ink overlap and dilated clearance overlap of `b` against `a`, split across
 * `bCx` so `resolveInterlockCollision` can distinguish a two-sided arch squeeze from a one-sided
 * serif tail touch.
 * @param {Uint8Array} maskA
 * @param {Uint8Array} clearMaskA
 * @param {any[]} b
 * @param {number} bCx
 * @param {number} size
 */
function overlapMetrics(maskA, clearMaskA, b, bCx, size) {
  const ringsB = groupRings(b)
  if (!ringsB.length) return { raw: 0, clear: 0, left: 0, right: 0 }
  const maskB = fill(ringsB, size, EM_BOX)
  const unitX = (EM_BOX[2] - EM_BOX[0]) / size
  const midCol = Math.max(0, Math.min(size - 1, Math.round((bCx - EM_BOX[0]) / unitX - 0.5)))
  let rawBoth = 0, clearBoth = 0, total = 0
  let leftWeighted = 0, rightWeighted = 0
  for (let r = 0; r < size; r++) {
    const base = r * size
    for (let c = 0; c < size; c++) {
      const i = base + c
      if (!maskB[i]) continue
      total++
      const rw = maskA[i] ? 1 : 0
      const cw = clearMaskA[i] ? 1 : 0
      rawBoth += rw
      clearBoth += cw
      const w = 3 * rw + cw
      if (w) {
        if (c < midCol) leftWeighted += w
        else rightWeighted += w
      }
    }
  }
  const denom = Math.max(total, 1)
  return { raw: rawBoth / denom, clear: clearBoth / denom, left: leftWeighted / denom, right: rightWeighted / denom }
}

/**
 * The share of `b`'s ink that lies on `a`'s, as both are drawn with their present weights.
 * @param {any[]} a
 * @param {any[]} b
 */
export function inkOverlap(a, b) {
  const maskA = fill(groupRings(a), GRID_SIZE, EM_BOX), maskB = fill(groupRings(b), GRID_SIZE, EM_BOX)
  let both = 0, total = 0
  for (let i = 0; i < maskB.length; i++) if (maskB[i]) { total++; both += maskA[i] }
  return both / Math.max(total, 1)
}

/** The top of a held part whose free ends are drawn in, as a share of the part's height. */
const TAPER_TOP = 0.3
/** How much of its reach past the body a held part's top keeps, how much at least where the sweeps still
 *  touch it, and in what steps it gives it up; and the least reach, as a share of the part's width, it
 *  draws in at all. */
const TAPER_KEEP = 0.5, TAPER_LEAST = 0.3, TAPER_STEP = 0.1, TAPER_REACH = 0.04

/**
 * Draw in the free ends of the top of a part an arch holds, as a font shortens the bar of 天 in 奏: the
 * bar of 石 under 𡗗 runs out past its 丿 and 口 toward the sweeps. Points in the part's top `TAPER_TOP` that
 * lie outside the span of the outline in the band as tall below it keep `TAPER_KEEP` of their reach past
 * it, or less down to `TAPER_LEAST` where that clears the sweeps. Only an end that reaches out further
 * than it stands tall is a bar's: a top no wider than its body, or a corner a stroke runs down from, as of
 * 口 or 刀, keeps its outline. Both masters move alike.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ size?: number, tol?: number, reach?: number }} [options] `reach` demands a bar end reaching at least
 *   that far past the body.
 * @returns {boolean} Whether the top was drawn in.
 */
export function taperTopUnderArch(a, b, { size = GRID_SIZE, tol = 0.004, reach: leastReach = 0 } = {}) {
  if (b.length !== 1 || !isMovablePart(b[0])) return false
  const [part] = b, drawn = part.part, [x0, y0, x1, y1] = part.source
  if (!(x1 > x0 && y1 > y0)) return false
  const maskA = fill(groupRings(a), size, EM_BOX), clearMaskA = dilateMask(maskA, size, 1)
  // A stroke that sweeps out lower down, as the 丿 of 石, leaves the bar's end above it free.
  const top = y1 - TAPER_TOP * (y1 - y0), below = top - TAPER_TOP * (y1 - y0)
  // The span is read off the outline's edges where they cross the band, a long straight edge included.
  let lo = Infinity, hi = -Infinity
  for (const { light } of drawn.contours) {
    for (let i = 0; i < light.length; i += 2) {
      const j = (i + 2) % light.length, [ax, ay, bx, by] = [light[i], light[i + 1], light[j], light[j + 1]]
      const from = Math.max(below, Math.min(ay, by)), to = Math.min(top, Math.max(ay, by))
      if (from > to) continue
      for (const y of [from, to]) {
        const x = ay === by ? (y === ay ? ax : NaN) : ax + (bx - ax) * (y - ay) / (by - ay)
        for (const v of ay === by ? [ax, bx] : [x]) if (Number.isFinite(v)) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
      }
    }
  }
  if (!(hi > lo)) return false
  // How far each side of the top reaches past the body, and how tall what reaches past it stands.
  const reach = [0, 0], low = [Infinity, Infinity], high = [-Infinity, -Infinity]
  for (const { light } of drawn.contours) {
    for (let i = 0; i < light.length; i += 2) {
      const side = light[i + 1] < top ? -1 : light[i] > hi ? 1 : light[i] < lo ? 0 : -1
      if (side < 0) continue
      reach[side] = Math.max(reach[side], side ? light[i] - hi : lo - light[i])
      low[side] = Math.min(low[side], light[i + 1]); high[side] = Math.max(high[side], light[i + 1])
    }
  }
  const free = [0, 1].map(side => reach[side] >= TAPER_REACH * (x1 - x0) && reach[side] > high[side] - low[side])
  if (!free[0] && !free[1] || Math.max(reach[0], reach[1]) < leastReach) return false
  // A free end slides in whole, its cap's outline kept, as a pen stops the bar sooner; where that would
  // carry a point past the next one along its outline that stays, as where the end turns down into a
  // stroke, the end is drawn in toward the body instead.
  const slid = (/** @type {number} */ x, /** @type {number} */ by) => x < lo && free[0] ? x + (1 - by) * reach[0]
    : x > hi && free[1] ? x - (1 - by) * reach[1] : x
  const drawnInto = (/** @type {number} */ x, /** @type {number} */ by) => x < lo && free[0] ? lo - (lo - x) * by
    : x > hi && free[1] ? hi + (x - hi) * by : x
  const drawnIn = (/** @type {number} */ share) => {
    const contours = drawn.contours.map((/** @type {any} */ contour) => {
      // Each master's own points stand at its own height; the light master says which are the top's.
      const moves = (/** @type {number} */ i) => contour.light[i + 1] >= top && slid(contour.light[i], share) !== contour.light[i]
      const move = (/** @type {Float64Array} */ points, /** @type {typeof slid} */ inward) => points.map((v, i) => i % 2 || contour.light[i + 1] < top ? v : inward(v, share))
      const sliding = move(contour.light, slid), n = sliding.length
      const folds = Array.from({ length: n / 2 }, (_, k) => 2 * k).some(i => moves(i) && [i - 2, i + 2].some(j => {
        const k = (j + n) % n
        if (moves(k)) return false
        const before = contour.light[i] - contour.light[k], after = sliding[i] - contour.light[k]
        return before !== 0 && Math.sign(after) !== Math.sign(before)
      }))
      const inward = folds ? drawnInto : slid
      return { ...contour, light: move(contour.light, inward), heavy: move(contour.heavy, inward) }
    })
    // The part keeps its own fields (strokes, fixed, kv), not only the drawn contours.
    const out = { ...drawn, contours, box: drawn.box }
    if (drawn.kv) Object.defineProperty(out, 'kv', { value: true, enumerable: false })
    return out
  }
  const clear = () => overlapMetrics(maskA, clearMaskA, b, (part.target[0] + part.target[2]) / 2, size).clear
  part.part = drawnIn(TAPER_KEEP)
  let best = clear(), kept = TAPER_KEEP
  for (let share = TAPER_KEEP - TAPER_STEP; share >= TAPER_LEAST - 1e-9 && best > tol; share -= TAPER_STEP) {
    part.part = drawnIn(share)
    const now = clear()
    if (now <= tol) { kept = share; break }
    if (now < best - 1e-6) { best = now; kept = share }
  }
  part.part = drawnIn(kept)
  return true
}

/**
 * Fit what an arch holds with its top drawn in before it is narrowed or lowered.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ stem?: number }} [options]
 * @returns {boolean} Whether `b` was adjusted.
 */
export function fitUnderArch(a, b, { stem = 80 } = {}) {
  const tapered = taperTopUnderArch(a, b)
  return resolveInterlockCollision(a, b, { stem, centred: true }) || tapered
}

/** How tall, as a share of what an arch holds, an outline stands for drawing its top in to bend more than a bar. */
const JOINED_BAR = 0.6

/**
 * Whether drawing in the top of what an arch holds would bend an outline that runs on down the part, as
 * the bar of 石 runs on into its 丿: drawn in, such a bar slants off its stroke.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ reach?: number }} [options] passed to `taperTopUnderArch`
 */
export function drawsInJoined(a, b, { reach = 0 } = {}) {
  const laid = b.map(p => p.part)
  if (!taperTopUnderArch(a, b, { reach })) return false
  const joined = b.some((p, k) => {
    const [, y0, , y1] = p.source
    return laid[k].contours.some((/** @type {any} */ c, /** @type {number} */ i) => {
      const [, cy0, , cy1] = pointsBox(c.light)
      return c.light.some((/** @type {number} */ v, /** @type {number} */ j) => v !== p.part.contours[i].light[j]) && cy1 - cy0 >= JOINED_BAR * (y1 - y0)
    })
  })
  b.forEach((p, k) => { p.part = laid[k] })
  return joined
}

/** The grid a held part's clearance under a shortened arch is read on, and the gap, as a share of the
 *  stem, it keeps from the sweeps: a hairline, so the arch stays as tall and close as it can. */
const WHOLE_GRID = 256, WHOLE_GAP = 0.1
/** The heights, as shares of its own, an arch is drawn at to stand over what it holds whole, from 0.975
 *  down to 0.6. */
const WHOLE_HEIGHTS = Array.from({ length: 16 }, (_, i) => 0.975 - 0.025 * i)

/** The share of what an arch holds an upright under the end of its top bar runs down, to be a wall the
 *  bar caps (the sides of 口 in 石); and the share of its overhang past it the bar keeps. */
const WALL_RUN = 0.3, WALL_KEEP = 0.5

/**
 * Whether drawing in the top bar of what an arch holds would end it inside a wall it caps, as cutting the
 * bar of 石 back past the side of its 口. A bar over a wider stroke or a slant, as the top of 天 or 禾, is
 * drawn in as the fonts draw it.
 * @param {any[]} a
 * @param {any[]} b
 * @param {number} stem
 * @returns {boolean}
 */
export function cutsWall(a, b, stem) {
  if (!b.length || !b.every(isMovablePart)) return false
  const copies = b.map(p => ({ ...p, target: p.target.slice() }))
  if (!shrinkTopBarUnderArch(fill(groupRings(a), GRID_SIZE, EM_BOX), copies, { stem })) return false
  const unit = (EM_BOX[2] - EM_BOX[0]) / GRID_SIZE, [, by0, , by1] = union(b.map(p => p.target))
  return b.some((p, i) => {
    const drawn = copies[i].part
    if (drawn === p.part) return false
    const [sx0, sy0, sx1, sy1] = p.source, [tx0, ty0, tx1, ty1] = p.target
    const toX = (/** @type {number} */ x) => tx0 + (x - sx0) * (tx1 - tx0) / (sx1 - sx0)
    const toY = (/** @type {number} */ y) => ty0 + (y - sy0) * (ty1 - ty0) / (sy1 - sy0)
    return p.part.contours.some((/** @type {any} */ c, /** @type {number} */ k) => {
      if (drawn.contours[k] === c) return false
      const [x0, y0, x1] = pointsBox(c.light), [n0, , n1] = pointsBox(drawn.contours[k].light)
      const [X0, X1, N0, N1] = [x0, x1, n0, n1].map(toX)
      const rest = fill(groupRings(b.map(q => (q === p
        ? { ...p, part: { ...p.part, contours: p.part.contours.filter((/** @type {any} */ _, /** @type {number} */ j) => j !== k) } }
        : q))), GRID_SIZE, EM_BOX)
      const r0 = Math.max(0, Math.ceil((EM_BOX[3] - toY(y0)) / unit))
      // The walls under the bar: columns inked down a run of `WALL_RUN` of the part. Ink that sweeps
      // past the bar's span is not a wall it caps.
      const run = Math.ceil(WALL_RUN * (by1 - by0) / unit)
      const walled = new Array(GRID_SIZE).fill(false)
      for (let col = 0; col < GRID_SIZE; col++) {
        let length = 0
        for (let r = r0; r < GRID_SIZE; r++) {
          length = rest[r * GRID_SIZE + col] ? length + 1 : 0
          if (length >= run) { walled[col] = true; break }
        }
      }
      const first = Math.max(0, Math.floor((X0 - EM_BOX[0]) / unit)), last = Math.min(GRID_SIZE - 1, Math.ceil((X1 - EM_BOX[0]) / unit) - 1)
      // A wall the bar caps stands under its overhang, in the outer 30% of the bar's span on either side;
      // a vertical run nearer the middle, as a slant crossing under the bar of 天, is not a wall it caps.
      const band = Math.max(1, Math.round((last - first + 1) * 0.3))
      let c0 = -1, c1 = -1
      for (let col = first; col <= Math.min(last, first + band - 1); col++) if (walled[col]) { c0 = col; break }
      for (let col = last; col >= Math.max(first, last - band + 1); col--) if (walled[col]) { c1 = col; break }
      if (c0 < 0 && c1 < 0) return false
      const u0 = EM_BOX[0] + c0 * unit, u1 = EM_BOX[0] + (c1 + 1) * unit
      const right = c1 >= 0 && N1 < X1 - 1 && N1 < Math.min(X1, u1 + WALL_KEEP * Math.max(0, X1 - u1))
      const left = c0 >= 0 && N0 > X0 + 1 && N0 > Math.max(X0, u0 - WALL_KEEP * Math.max(0, u0 - X0))
      return right || left
    })
  })
}

/**
 * Draw an arch cut as one piece at the tallest of `WHOLE_HEIGHTS`, its top kept, that leaves what it
 * holds clear of it by `WHOLE_GAP` of a stem where neither is moved otherwise. Leaves both as they were
 * where none does.
 * @param {any[]} a
 * @param {any[]} b
 * @param {number} stem
 * @returns {'clear' | 'shortened' | null} `'clear'` where it already clears, `'shortened'` where the arch
 *   was drawn shorter, null where it fails to or is not one piece.
 */
export function archOver(a, b, stem) {
  if (a.length !== 1 || !b.length || !b.every(isMovablePart)) return null
  const [arch] = a, laid = arch.target.slice()
  if (!(laid[3] > union(b.map(p => p.target))[3])) return null
  const maskB = fill(groupRings(b), WHOLE_GRID, EM_BOX)
  const cells = Math.ceil(WHOLE_GAP * stem / ((EM_BOX[3] - EM_BOX[1]) / WHOLE_GRID))
  const clear = () => {
    const near = dilateMask(fill(groupRings(a), WHOLE_GRID, EM_BOX), WHOLE_GRID, cells)
    return !maskB.some((v, i) => v && near[i])
  }
  if (clear()) return 'clear'
  for (const height of WHOLE_HEIGHTS) {
    arch.target = [laid[0], laid[3] - (laid[3] - laid[1]) * height, laid[2], laid[3]]
    if (clear()) return 'shortened'
  }
  arch.target = laid
  return null
}

/** Clearance is read on a grid this fine, from the rows this share of the way up from the closest. */
const BALANCE_GRID = 256, BALANCE_ROWS = 0.1
/** The faces' own characters differ by about this much between the two sides (拳 56 and 54, 秦 50 and 58,
 *  Fangsong 泰 56 and 32), so a part within it stays where the layout put it. */
const BALANCE_SPREAD = 12

/**
 * The sideways clearance from what an arch holds to the sweep on each side of it, in em units: over the
 * rows where a sweep faces the held part, the one a tenth of the way up from the closest. Null on a side
 * no sweep faces.
 * @param {any[]} a
 * @param {any[]} b
 * @returns {[number | null, number | null]}
 */
export function sideClearance(a, b) {
  const size = BALANCE_GRID, maskA = fill(groupRings(a), size, EM_BOX), maskB = fill(groupRings(b), size, EM_BOX)
  /** @type {number[][]} */
  const found = [[], []]
  for (let y = 0; y < size; y++) {
    let first = -1, last = -1
    for (let x = 0; x < size; x++) if (maskB[y * size + x]) { if (first < 0) first = x; last = x }
    if (first < 0) continue
    for (let x = first - 1; x >= 0; x--) if (maskA[y * size + x]) { found[0].push(first - x - 1); break }
    for (let x = last + 1; x < size; x++) if (maskA[y * size + x]) { found[1].push(x - last - 1); break }
  }
  const unit = (EM_BOX[2] - EM_BOX[0]) / size
  return /** @type {[number | null, number | null]} */ (found.map(gaps =>
    gaps.length ? gaps.sort((p, q) => p - q)[Math.floor(BALANCE_ROWS * gaps.length)] * unit : null))
}

/**
 * Slide what an arch holds until it stands about as clear of one sweep as of the other, which is where
 * the faces draw it (拳, 奏, 豢, 春). It moves by no more than `most`, and stays where a sweep faces it on
 * one side only.
 * @param {any[]} a
 * @param {any[]} b
 * @param {number} most
 * @returns {boolean} Whether `b` was moved.
 */
export function balanceUnderArch(a, b, most) {
  if (!a.length || !b.length || !b.every(isMovablePart)) return false
  let moved = 0
  for (let pass = 0; pass < 3; pass++) {
    const [left, right] = sideClearance(a, b)
    if (left === null || right === null) break
    const lean = right - left, excess = Math.sign(lean) * Math.max(0, Math.abs(lean) - BALANCE_SPREAD) / 2
    const move = Math.max(-most - moved, Math.min(most - moved, excess))
    if (Math.abs(move) < 2) break
    for (const p of b) p.target = [p.target[0] + move, p.target[1], p.target[2] + move, p.target[3]]
    moved += move
  }
  return moved !== 0
}

/**
 * Scan `maskA` outward from `(midCol, row)` to find the nearest left or right arch wall x-coord.
 * @param {Uint8Array} maskA
 * @param {number} size
 * @param {number} row
 * @param {number} midCol
 * @param {-1 | 1} dir
 * @param {number} unitX
 */
function scanArchWall(maskA, size, row, midCol, dir, unitX) {
  const r = Math.max(0, Math.min(size - 1, row))
  const base = r * size
  for (let c = midCol; c >= 0 && c < size; c += dir) {
    if (maskA[base + c]) {
      return dir < 0 ? EM_BOX[0] + (c + 1) * unitX : EM_BOX[0] + c * unitX
    }
  }
  return dir < 0 ? -Infinity : Infinity
}

/**
 * Whether vertical pair `(a, b)` is a genuine arch-pocket interlock:
 * 1. The learned boxes interlock deeply (`boxB[3] - boxA[1] >= max(95, 1.2 * stem, 1.5 * facingY)`).
 * 2. `a`'s raster mask actually forms an open pocket flanked by ink legs on BOTH sides of `b`'s
 *    horizontal centre inside the overlap band (so non-arch stacks like 蜝 fall through to normal
 *    spacing).
 * 3. The pocket is open downward at `b`'s horizontal centre, which a closed counter like 口 is not.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ facingY?: number, stem?: number, size?: number }} [options]
 */
export function isInterlockedVerticalPair(a, b, { facingY = 20, stem = 80, size = GRID_SIZE } = {}) {
  if (!a?.length || !b?.length) return false
  if (a.some(p => p.cut) || !b.every(isMovablePart)) return false
  const boxA = union(a.map(p => p.target))
  const boxB = union(b.map(p => p.target))
  const interlock = boxB[3] - boxA[1]
  const pairH = Math.max(boxA[3] - boxB[1], 1)
  const minInterlock = Math.min(Math.max(95, 1.2 * Math.max(stem, 40)), Math.max(55, 0.105 * pairH))
  if (interlock < Math.max(minInterlock, facingY * 1.5)) return false

  const widthB = boxB[2] - boxB[0]
  if (!(widthB > 0)) return false
  const ringsA = groupRings(a)
  const ringsB = groupRings(b)
  if (!ringsA.length || !ringsB.length) return false
  const maskA = fill(ringsA, size, EM_BOX)
  const maskB = fill(ringsB, size, EM_BOX)
  const unitX = (EM_BOX[2] - EM_BOX[0]) / size
  const unitY = (EM_BOX[3] - EM_BOX[1]) / size
  const midCol = Math.max(0, Math.min(size - 1, Math.round(((boxB[0] + boxB[2]) / 2 - EM_BOX[0]) / unitX - 0.5)))

  // Gate on b's actual ink inside the pocket, not empty space between box edges: a's flanking legs
  // must run beside rows where b actually has ink.
  // A pocket opens downward: a closed counter such as 口 has a floor under the same column.
  const floorRow = Math.max(0, Math.min(size - 1, Math.round((EM_BOX[3] - boxA[1]) / unitY)))
  /** @param {number} row */
  const hasFloorBelow = row => {
    for (let rr = row + 1; rr <= floorRow; rr++) if (maskA[rr * size + midCol]) return true
    return false
  }
  let openPocketRows = 0
  const samples = 5
  const yLo = boxA[1] + 0.10 * interlock
  const yHi = boxB[3] - 0.15 * interlock
  for (let s = 0; s < samples; s++) {
    const y = yLo + (yHi - yLo) * (s / (samples - 1))
    const r = Math.max(0, Math.min(size - 1, Math.round((EM_BOX[3] - y) / unitY)))
    if (maskA[r * size + midCol]) continue
    if (hasFloorBelow(r)) continue
    const lw = scanArchWall(maskA, size, r, midCol, -1, unitX)
    const rw = scanArchWall(maskA, size, r, midCol, 1, unitX)
    if (!Number.isFinite(lw) || !Number.isFinite(rw) || rw - lw < 0.35 * widthB) continue
    const cLo = Math.max(0, Math.floor((lw - EM_BOX[0]) / unitX))
    const cHi = Math.min(size - 1, Math.ceil((rw - EM_BOX[0]) / unitX))
    let hasBInk = false
    const base = r * size
    for (let c = cLo; c <= cHi; c++) {
      if (maskB[base + c]) { hasBInk = true; break }
    }
    if (hasBInk) openPocketRows++
  }
  return openPocketRows >= 2
}

/**
 * Whether `maskP` has a vertical stem/wall descending directly below the outer corner `[cx0..cx1]`
 * of a top bar (a 直角 / right-angle corner like in 臼, 㔾, 日, 目, or the right corner of 刀).
 * Ends with a 直角 must never be retracted independently of the whole component.
 * @param {Uint8Array} maskP
 * @param {number} size
 * @param {number} xLo
 * @param {number} xHi
 * @param {number} barBottomY
 * @param {number} heightB
 * @param {number} unitX
 * @param {number} unitY
 */
function hasCornerStemBelow(maskP, size, xLo, xHi, barBottomY, heightB, unitX, unitY) {
  const c0 = Math.max(0, Math.floor((xLo - EM_BOX[0]) / unitX))
  const c1 = Math.min(size - 1, Math.ceil((xHi - EM_BOX[0]) / unitX))
  const r0 = Math.max(0, Math.floor((EM_BOX[3] - (barBottomY - 0.01 * heightB)) / unitY))
  const r1 = Math.min(size - 1, Math.ceil((EM_BOX[3] - (barBottomY - 0.14 * heightB)) / unitY))
  if (r1 < r0 || c1 < c0) return false
  let hasImmediateContact = false
  let inkRows = 0
  for (let r = r0; r <= r1; r++) {
    const base = r * size
    let hit = false
    for (let c = c0; c <= c1; c++) {
      if (maskP[base + c]) { hit = true; break }
    }
    if (hit) {
      inkRows++
      if (r <= r0 + 1) hasImmediateContact = true
    }
  }
  return hasImmediateContact && inkRows >= Math.max(2, Math.round(0.75 * (r1 - r0 + 1)))
}

/**
 * Whether other ink of the operand meets a bar within `span` of either end, as the uprights of a
 * frame meet its floor.
 * @param {Uint8Array} others the operand's raster without the bar
 * @param {number} size
 * @param {{ x0: number, y0: number, x1: number, y1: number }} bar
 * @param {number} span
 */
function hasJointAtEnds(others, size, bar, span) {
  const unitX = (EM_BOX[2] - EM_BOX[0]) / size, unitY = (EM_BOX[3] - EM_BOX[1]) / size
  const r0 = Math.max(0, Math.floor((EM_BOX[3] - bar.y1) / unitY) - 1)
  const r1 = Math.min(size - 1, Math.ceil((EM_BOX[3] - bar.y0) / unitY))
  for (const [lo, hi] of [[bar.x0, bar.x0 + span], [bar.x1 - span, bar.x1]]) {
    const c0 = Math.max(0, Math.floor((lo - EM_BOX[0]) / unitX))
    const c1 = Math.min(size - 1, Math.ceil((hi - EM_BOX[0]) / unitX) - 1)
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (others[r * size + c]) return true
  }
  return false
}

/**
 * The horizontal bar at the top of a raster whose strokes share one outline: its ink, its rows, the
 * columns where the strokes below join it, and the `body` ink that stands on it above those columns. `null` without a run of `minRun` cells.
 * @param {Uint8Array} mask
 * @param {number} size
 * @param {number} rTop
 * @param {number} rLimit
 * @param {number} minRun
 * @returns {{ mask: Uint8Array, barRow: number, topRow: number, bottomRow: number, neck: [number, number], body: Uint8Array } | null}
 */
function weldedBar(mask, size, rTop, rLimit, minRun) {
  /** @param {number} r @returns {[number, number]} */
  const longestRun = r => {
    let lo = 0, len = 0, start = -1
    for (let c = 0; c <= size; c++) {
      if (c < size && mask[r * size + c]) { if (start < 0) start = c; continue }
      if (start >= 0 && c - start > len) { lo = start; len = c - start }
      start = -1
    }
    return [lo, len]
  }
  let barRow = -1, lo = 0, len = 0
  for (let r = rTop; r <= rLimit; r++) {
    const run = longestRun(r)
    if (run[1] > len) { barRow = r; lo = run[0]; len = run[1] }
  }
  if (barRow < 0 || len < minRun) return null
  // A wide body under the bar is narrower than the bar itself.
  const barRun = Math.max(minRun, 0.8 * len)
  let bottomRow = barRow
  while (bottomRow < size - 1 && longestRun(bottomRow + 1)[1] >= barRun) bottomRow++

  let topRow = barRow
  while (topRow > 0 && longestRun(topRow - 1)[1] >= barRun) topRow--

  /**
   * Ink in rows `[r0..r1]` connected to the cells of `stack`.
   * @param {number[]} stack @param {number} r0 @param {number} r1
   */
  const connected = (stack, r0, r1) => {
    const seen = new Uint8Array(mask.length)
    for (const i of stack) seen[i] = 1
    /** @param {number} i */
    const visit = i => { if (mask[i] && !seen[i]) { seen[i] = 1; stack.push(i) } }
    while (stack.length) {
      const i = /** @type {number} */ (stack.pop())
      const r = Math.floor(i / size), c = i % size
      if (c > 0) visit(i - 1)
      if (c < size - 1) visit(i + 1)
      if (r > r0) visit(i - size)
      if (r < r1) visit(i + size)
    }
    return seen
  }
  const out = connected([barRow * size + lo], rTop, bottomRow)

  let n0 = -1, n1 = -1
  for (let c = 0; c < size && bottomRow < size - 1; c++) {
    if (!out[bottomRow * size + c] || !mask[(bottomRow + 1) * size + c]) continue
    if (n0 < 0) n0 = c
    n1 = c
  }
  if (n0 < 0) n0 = n1 = Math.round(lo + (len - 1) / 2)
  // A stroke standing on the bar over the neck (the dot of 市) belongs to the body.
  const standing = []
  for (let c = n0; c <= n1 && topRow > rTop; c++) {
    const i = (topRow - 1) * size + c
    if (mask[i] && out[i + size]) standing.push(i)
  }
  const body = connected(standing, rTop, Math.max(rTop, topRow - 1))
  for (let i = 0; i < body.length; i++) if (body[i]) out[i] = 0
  return { mask: out, barRow, topRow, bottomRow, neck: [n0, n1], body }
}

/**
 * How far each outline x travels when a bar `[x0..x1]` loses `left` and `right` at its ends. A bar
 * with a straight shaft moves its ends rigidly, so a triangular serif keeps its shape. A bowed or
 * slanted stroke has points all along it, and shortens evenly between two rigid caps of `cap`.
 * @param {ArrayLike<number>} points
 * @param {number} x0
 * @param {number} x1
 * @param {number} left
 * @param {number} right
 * @param {number} cap
 * @returns {(x: number) => number}
 */
function barShortening(points, x0, x1, left, right, cap) {
  const span = x1 - x0
  const xs = []
  for (let i = 0; i < points.length; i += 2) xs.push(points[i])
  xs.sort((a, b) => a - b)
  let gap = 0, mid = 0
  for (let i = 1; i < xs.length; i++) {
    if (xs[i] - xs[i - 1] > gap) { gap = xs[i] - xs[i - 1]; mid = (xs[i] + xs[i - 1]) / 2 }
  }
  if (gap >= 0.4 * span && gap - left - right >= 0.1 * span) return x => (x < mid ? left : -right)
  const capW = Math.min(0.22 * span, cap)
  const lo = x0 + capW, hi = x1 - capW
  return x => {
    if (x <= lo) return left
    if (x >= hi) return -right
    const u = (x - lo) / Math.max(hi - lo, 1)
    return left * (1 - u) - right * u
  }
}

/**
 * Shrink a T/丁-style topmost horizontal bar (or slanted top stroke like 禾 in 秦) on `b` when
 * `a`'s arch legs flank it and crowd or collide with its ends. Handles both separate top-bar
 * contours and welded single-contour glyphs (like serif 豕 in 豢) without mutating cached glyphs.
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
  const margin = Math.max(14, 0.18 * Math.max(stem, 40))
  // A bar's upright can be a separate part of the same operand.
  const maskB = fill(groupRings(b), size, EM_BOX)
  let changed = false

  for (const p of b) {
    if (!p.part?.contours?.length) continue
    const [sx0, sy0, sx1, sy1] = p.source
    const [tx0, ty0, tx1, ty1] = p.target
    if (!(sx1 > sx0 && sy1 > sy0)) continue
    const sx = (tx1 - tx0) / (sx1 - sx0)
    const sy = (ty1 - ty0) / (sy1 - sy0)

    const maxBarH = Math.max(1.6 * Math.max(stem, 40), 0.16 * widthB)
    /** @type {{ index: number, x0: number, y0: number, x1: number, y1: number, w: number } | null} */
    let best = null
    /** @type {Array<{ index: number, x0: number, y0: number, x1: number, y1: number, w: number }>} */
    const bars = []
    for (let idx = 0; idx < p.part.contours.length; idx++) {
      const c = p.part.contours[idx]
      const [cx0, cy0, cx1, cy1] = pointsBox(c.light)
      const x0 = tx0 + (cx0 - sx0) * sx
      const y0 = ty0 + (cy0 - sy0) * sy
      const x1 = tx0 + (cx1 - sx0) * sx
      const y1 = ty0 + (cy1 - sy0) * sy
      const w = x1 - x0, h = y1 - y0
      if (w < 0.45 * widthB || h > maxBarH) continue
      bars.push({ index: idx, x0, y0, x1, y1, w })
      if (y1 < boxB[3] - 0.30 * heightB) continue
      if (!best || y1 > best.y1 + 0.04 * heightB || (Math.abs(y1 - best.y1) <= 0.04 * heightB && w > best.w)) {
        best = { index: idx, x0, y0, x1, y1, w }
      }
    }

    const ringsP = groupRings([p])
    if (!ringsP.length) continue
    const maskP = fill(ringsP, size, EM_BOX)

    /**
     * Whether `[xLo..xHi]` has any ink below `barBottomY` within `0.35 * heightB` (e.g. 弓's 2nd bar).
     * @param {number} xLo
     * @param {number} xHi
     * @param {number} barBottomY
     */
    const hasSupportBelow = (xLo, xHi, barBottomY) => {
      const c0 = Math.max(0, Math.floor((xLo - EM_BOX[0]) / unitX))
      const c1 = Math.min(size - 1, Math.ceil((xHi - EM_BOX[0]) / unitX))
      const r0 = Math.max(0, Math.floor((EM_BOX[3] - (barBottomY - 0.02 * heightB)) / unitY))
      const r1 = Math.min(size - 1, Math.ceil((EM_BOX[3] - (barBottomY - 0.35 * heightB)) / unitY))
      for (let r = r0; r <= r1; r++) {
        const base = r * size
        for (let c = c0; c <= c1; c++) if (maskB[base + c]) return true
      }
      return false
    }

    const top = best
    // A free bar below the top one (the long stroke of 言) can still reach the foot of a leg. It
    // shortens by the same amount at both ends, which keeps it centred on its component.
    const lower = top ? bars.filter(c => c !== top && c.y1 < top.y0) : []
    for (const best of top ? [top, ...lower] : []) {
      const cornerSpan = Math.max(0.16 * best.w, 0.9 * Math.max(stem, 40))
      const leftCorner = hasCornerStemBelow(maskB, size, best.x0, best.x0 + cornerSpan, best.y0, heightB, unitX, unitY)
      const rightCorner = hasCornerStemBelow(maskB, size, best.x1 - cornerSpan, best.x1, best.y0, heightB, unitX, unitY)
      if (leftCorner && rightCorner) continue
      // When one end forms a right-angle corner (e.g. 弓 vs 刀), only allow retracting the opposite
      // end if it is a true cantilever overhanging empty space (like 刀), not aligned over another
      // stacked bar/wall (like 弓).
      if (rightCorner && hasSupportBelow(best.x0, best.x0 + cornerSpan, best.y0)) continue
      if (leftCorner && hasSupportBelow(best.x1 - cornerSpan, best.x1, best.y0)) continue

      // Scan every rasterized row of the candidate top bar / slanted top stroke against maskA so
      // angled end caps and diagonal arch legs (e.g. 禾's top flat 丿 under 𡗗 in 秦) get true
      // clearance at the closest point, not just at the single extreme-x vertex.
      const orig = p.part.contours[best.index]
      const maskBar = fill(groupRings([{ ...p, part: { ...p.part, contours: [orig] } }]), size, EM_BOX)
      const barCx = (best.x0 + best.x1) / 2
      const midCol = Math.max(0, Math.min(size - 1, Math.round((barCx - EM_BOX[0]) / unitX - 0.5)))

      let shrinkL = 0, shrinkR = 0
      let sawLeftWall = false, sawRightWall = false
      for (let r = 0; r < size; r++) {
        const base = r * size
        let c0 = -1, c1 = -1
        for (let c = 0; c < size; c++) {
          if (maskBar[base + c]) { if (c0 < 0) c0 = c; c1 = c }
        }
        if (c0 < 0) continue
        const lw = leftCorner ? -Infinity : scanArchWall(maskA, size, r, midCol, -1, unitX)
        const rw = rightCorner ? Infinity : scanArchWall(maskA, size, r, midCol, 1, unitX)
        if (Number.isFinite(lw) && Number.isFinite(rw) && rw <= lw + 2 * margin) continue
        const rowX0 = EM_BOX[0] + c0 * unitX
        const rowX1 = EM_BOX[0] + (c1 + 1) * unitX
        if (Number.isFinite(lw)) {
          sawLeftWall = true
          const t = Math.max(0, Math.min(0.45, (rowX0 - best.x0) / best.w))
          const need = ((lw + margin) - rowX0) / (1 - t)
          if (need > shrinkL) shrinkL = need
        }
        if (Number.isFinite(rw)) {
          sawRightWall = true
          const t = Math.max(0.55, Math.min(1, (rowX1 - best.x0) / best.w))
          const need = (rowX1 - (rw - margin)) / t
          if (need > shrinkR) shrinkR = need
        }
      }
      if (!sawLeftWall && !sawRightWall) continue
      if (best !== top) {
        if (leftCorner || rightCorner) continue
        const others = b.map(q => (q === p
          ? { ...p, part: { ...p.part, contours: p.part.contours.filter((/** @type {any} */ _, /** @type {number} */ i) => i !== best.index) } }
          : q))
        if (hasJointAtEnds(fill(groupRings(others), size, EM_BOX), size, best, cornerSpan)) continue
        shrinkL = shrinkR = Math.max(shrinkL, shrinkR)
      }
      if (shrinkL + shrinkR < 8) continue

      let newX0 = best.x0 + shrinkL
      let newX1 = best.x1 - shrinkR
      // A lower bar longer than its neighbours stays the longest.
      const shorter = best === top ? [] : bars.filter(c => c.w < 0.97 * best.w).map(c => c.w)
      const minW = Math.min(best.w, Math.max(0.50 * best.w, 1.1 * Math.max(0, ...shorter)))
      if (newX1 - newX0 < minW) {
        const deficit = minW - (newX1 - newX0)
        const total = shrinkL + shrinkR
        newX0 -= deficit * (shrinkL / total)
        newX1 += deficit * (shrinkR / total)
      }
      if (newX1 - newX0 >= best.w - 4) continue

      const outL = Float64Array.from(orig.light)
      const sameHeavy = orig.heavy === orig.light
      const outH = sameHeavy ? outL : Float64Array.from(orig.heavy)
      const [bx0, , bx1] = pointsBox(orig.light)
      const bSpan = bx1 - bx0
      if (!(bSpan > 0)) continue
      const deltaL = (newX0 - best.x0) / sx
      const deltaR = (best.x1 - newX1) / sx
      const shift = barShortening(orig.light, bx0, bx1, deltaL, deltaR, (1.1 * Math.max(stem, 40)) / sx)
      for (let i = 0; i < outL.length; i += 2) {
        const delta = shift(orig.light[i])
        outL[i] += delta
        if (!sameHeavy) outH[i] += delta
      }

      const newContours = p.part.contours.slice()
      newContours[best.index] = { ...orig, light: outL, heavy: outH }
      p.part = { ...p.part, contours: newContours }
      changed = true
    }
    if (top) continue

    // Fallback strictly for welded single/two-contour lower operands (e.g. serif 豕 in 豢, serif 刀
    // in 券): never run on multi-contour non-bar tops like 糸 (幺) or 韋. Require a genuine
    // continuous horizontal bar run spanning >= 45% of widthB in the top 22% of the raster mask.
    if (p.part.contours.length > 2) continue
    const rTop = Math.max(0, Math.floor((EM_BOX[3] - ty1) / unitY))
    const rLimit = Math.min(size - 1, Math.ceil((EM_BOX[3] - (ty1 - 0.22 * (ty1 - ty0))) / unitY))
    const bar = weldedBar(maskP, size, rTop, rLimit, (0.45 * widthB) / unitX)
    if (!bar) continue
    const { barRow, mask: maskBar } = bar
    let barX0 = Infinity, barX1 = -Infinity
    /** @type {Array<{ r: number, x0: number, x1: number }>} */
    const bandRows = []
    for (let r = rTop; r <= bar.bottomRow; r++) {
      const base = r * size
      let c0 = -1, c1 = -1
      for (let c = 0; c < size; c++) if (maskBar[base + c]) { if (c0 < 0) c0 = c; c1 = c }
      if (c0 < 0) continue
      const rx0 = EM_BOX[0] + c0 * unitX
      const rx1 = EM_BOX[0] + (c1 + 1) * unitX
      bandRows.push({ r, x0: rx0, x1: rx1 })
      barX0 = Math.min(barX0, rx0)
      barX1 = Math.max(barX1, rx1)
    }
    const barW = barX1 - barX0

    const barY = EM_BOX[3] - (barRow + 0.5) * unitY
    const barBotY = barY - 0.5 * Math.max(stem, 40)
    const cornerSpan = Math.max(0.16 * barW, 0.9 * Math.max(stem, 40))
    const leftCorner = hasCornerStemBelow(maskB, size, barX0, barX0 + cornerSpan, barBotY, heightB, unitX, unitY)
    const rightCorner = hasCornerStemBelow(maskB, size, barX1 - cornerSpan, barX1, barBotY, heightB, unitX, unitY)
    if (leftCorner && rightCorner) continue
    if (rightCorner && hasSupportBelow(barX0, barX0 + cornerSpan, barBotY)) continue
    if (leftCorner && hasSupportBelow(barX1 - cornerSpan, barX1, barBotY)) continue

    const barCx = (barX0 + barX1) / 2
    const midCol = Math.max(0, Math.min(size - 1, Math.round((barCx - EM_BOX[0]) / unitX - 0.5)))
    let shrinkL = 0, shrinkR = 0
    let sawLeftWall = false, sawRightWall = false
    for (const row of bandRows) {
      const lw = leftCorner ? -Infinity : scanArchWall(maskA, size, row.r, midCol, -1, unitX)
      const rw = rightCorner ? Infinity : scanArchWall(maskA, size, row.r, midCol, 1, unitX)
      if (Number.isFinite(lw) && Number.isFinite(rw) && rw <= lw + 2 * margin) continue
      if (Number.isFinite(lw)) {
        sawLeftWall = true
        const t = Math.max(0, Math.min(0.45, (row.x0 - barX0) / barW))
        const need = ((lw + margin) - row.x0) / (1 - t)
        if (need > shrinkL) shrinkL = need
      }
      if (Number.isFinite(rw)) {
        sawRightWall = true
        const t = Math.max(0.55, Math.min(1, (row.x1 - barX0) / barW))
        const need = (row.x1 - (rw - margin)) / t
        if (need > shrinkR) shrinkR = need
      }
    }
    if (!sawLeftWall && !sawRightWall) continue
    if (shrinkL + shrinkR < 8) continue

    let newX0 = barX0 + shrinkL
    let newX1 = barX1 - shrinkR

    const minW = 0.50 * barW
    if (newX1 - newX0 < minW) {
      const deficit = minW - (newX1 - newX0)
      const total = shrinkL + shrinkR
      newX0 -= deficit * (shrinkL / total)
      newX1 += deficit * (shrinkR / total)
    }
    if (newX1 - newX0 >= barW - 4) continue

    // The two ends travel rigidly and the straight shaft between an end and the neck takes up the
    // shortening, so a triangular serif keeps its shape. Outline points off the bar stay put: a
    // neighbouring stroke's tip can reach almost as high as the bar (丿 of 豕).
    // The outline is read in its light coordinates, so the bar is found in the light drawing too.
    const light = p.weight?.some(Boolean)
      ? weldedBar(fill(groupRings([{ ...p, weight: [0, 0] }]), size, EM_BOX), size, rTop, rLimit, (0.45 * widthB) / unitX)
      : bar
    if (!light) continue
    const neckX0 = EM_BOX[0] + light.neck[0] * unitX
    const neckX1 = EM_BOX[0] + (light.neck[1] + 1) * unitX
    const moveL = newX0 - barX0
    const moveR = barX1 - newX1
    const nearBar = dilateMask(light.mask, size, 1)
    const nearBody = dilateMask(light.body, size, 1)
    const barFloor = EM_BOX[3] - (light.bottomRow + 1.5) * unitY
    const newContours = p.part.contours.map((/** @type {any} */ c) => {
      const srcL = c.light, srcH = c.heavy, sameHeavy = srcH === srcL
      /** @type {Float64Array | null} */ let outL = null
      /** @type {Float64Array | null} */ let outH = null
      for (let i = 0; i < srcL.length; i += 2) {
        const tx = tx0 + (srcL[i] - sx0) * sx
        const ty = ty0 + (srcL[i + 1] - sy0) * sy
        if (ty < barFloor) continue
        const col = Math.max(0, Math.min(size - 1, Math.floor((tx - EM_BOX[0]) / unitX)))
        const row = Math.max(0, Math.min(size - 1, Math.floor((EM_BOX[3] - ty) / unitY)))
        if (!nearBar[row * size + col] || (row <= light.topRow && nearBody[row * size + col])) continue
        let deltaTx = 0
        if (tx < neckX0 - unitX) deltaTx = Math.min(moveL, neckX0 - unitX - tx)
        else if (tx > neckX1 + unitX) deltaTx = -Math.min(moveR, tx - neckX1 - unitX)
        if (Math.abs(deltaTx) < 0.5) continue
        const deltaSrc = deltaTx / sx
        if (!outL) {
          outL = Float64Array.from(srcL)
          outH = sameHeavy ? outL : Float64Array.from(srcH)
        }
        outL[i] += deltaSrc
        if (!sameHeavy && outH) outH[i] += deltaSrc
      }
      return outL ? { ...c, light: outL, heavy: sameHeavy ? outL : outH } : c
    })
    p.part = { ...p.part, contours: newContours }
    changed = true
  }

  return changed
}

const TRIM_STEP = 0.05
const TRIM_MOST = 0.5

/**
 * Shorten the slanted stroke `b` leads with (天 under 𡗗 in the brush faces) until each end stands
 * clear of `a`'s leg. No raster row holds the whole of such a stroke, so its ends are moved as
 * strokes. An end gives up at most half its reach from the stem, and only where that helps.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ size?: number }} [options]
 * @returns {boolean} Whether the stroke was shortened.
 */
export function trimFirstStroke(a, b, { size = GRID_SIZE } = {}) {
  if (b.length !== 1 || !isMovablePart(b[0])) return false
  const [part] = b, drawn = part.part, trims = firstStrokeTrims(drawn)
  if (!trims) return false
  const maskA = fill(groupRings(a), size, EM_BOX), clearMaskA = dilateMask(maskA, size, 1)
  const middle = (part.target[0] + part.target[2]) / 2
  const shares = [0, 0]
  const crowding = () => {
    part.part = shares.some(Boolean) ? trims(shares) : drawn
    const { left, right } = overlapMetrics(maskA, clearMaskA, b, middle, size)
    return [left, right]
  }
  for (const side of [0, 1]) {
    let best = crowding()[side], kept = 0
    for (let share = TRIM_STEP; best > 0 && share <= TRIM_MOST + 1e-9; share += TRIM_STEP) {
      shares[side] = share
      const now = crowding()[side]
      if (now < best) { best = now; kept = share }
    }
    shares[side] = kept
  }
  crowding()
  return shares.some(Boolean)
}

/**
 * Resolve collisions on an interlocked vertical pair:
 * 1. If `b` has a T/丁-style topmost horizontal bar (separate or welded) or slanted top stroke
 *    flanked by `a`'s arch legs, clamp the protruding non-corner side(s) to fit the arch opening.
 * 2. If 2D ink still welds or encroaches inside dilated clearance (`radius = 1` cell ≈ 8 units),
 *    apply the cheapest bottom-anchored lowering or narrowing (`sx >= 0.90`) to `b`, with tighter
 *    bounds when only one side touches. One-sided narrowing holds the uncrowded edge fixed if
 *    this clears the contact; unresolved contacts and two-sided squeezes keep `b` centred.
 * Moves `a` only to draw an arch cut as one piece shorter over what it holds. Returns `true` if `b`
 * was adjusted.
 * @param {any[]} a
 * @param {any[]} b
 * @param {{ tol?: number, stem?: number, size?: number, centred?: boolean }} [options] `centred` keeps
 *   `b`'s centre where it is however it is narrowed, lets it narrow to 0.80 before it is lowered, and holds
 *   it within `HELD_ASPECT` of its own proportions, lowering it onto its foot where it cannot narrow or
 *   drawing a one-piece arch shorter over it where that costs less.
 */
export function resolveInterlockCollision(a, b, { tol = CLEAR_OVERLAP_TOL, stem = 80, size = GRID_SIZE, centred = false } = {}) {
  if (!a?.length || !b?.length || !b.every(isMovablePart)) return false
  const ringsA = groupRings(a)
  if (!ringsA.length) return false
  const maskA = fill(ringsA, size, EM_BOX)
  const clearMaskA = dilateMask(maskA, size, 1)

  const shrunkBar = shrinkTopBarUnderArch(maskA, b, { stem, size })

  const origTargets = b.map(p => p.target.slice())
  const boxB = union(origTargets)
  const bCx = (boxB[0] + boxB[2]) / 2
  const bY0 = boxB[1]
  const bH = Math.max(boxB[3] - boxB[1], 1)

  const base = overlapMetrics(maskA, clearMaskA, b, bCx, size)
  if (base.raw <= RAW_OVERLAP_TOL && base.clear <= tol) return shrunkBar

  // A squeeze between both arch legs may narrow b to 0.90 and lower it by up to 60 units. A touch
  // on one side (a serif tail, as 大 over 區 in 奩, or the 丿 of 手 under 𠔉 in 拳) moves b by 20
  // units and 0.95 at most, since the native designs keep such a stroke tucked under the arch.
  const maxSide = Math.max(base.left, base.right)
  const minSide = Math.min(base.left, base.right)
  const twoSidedSqueeze = maxSide > 0 && minSide >= 0.25 * maxSide
  // A single crowded edge can retract without pulling the clear edge away from its learned position.
  let anchorX = twoSidedSqueeze || centred ? bCx : base.left > base.right ? boxB[2] : boxB[0]
  const scales = centred ? (twoSidedSqueeze ? CENTRED_SCALES : CENTRED_ONE_SIDED_SCALES)
    : twoSidedSqueeze ? NARROW_SCALES : ONE_SIDED_SCALES
  const shifts = twoSidedSqueeze ? DOWN_SHIFTS : ONE_SIDED_SHIFTS

  // How much narrower than tall what an arch holds is drawn, against its own outline.
  const source = union(b.map(p => p.source))
  const aspect = ((boxB[2] - boxB[0]) / Math.max(source[2] - source[0], 1)) / (bH / Math.max(source[3] - source[1], 1))
  // What an arch holds narrows no thinner than `HELD_ASPECT` of its own proportions.
  const narrowest = centred ? HELD_ASPECT / aspect : 0
  /** @param {number} sx @param {number} dy @param {boolean} [deep] */
  const applyCandidate = (sx, dy, deep = false) => {
    // Anchor b's bottom when lowering its top so b never drops below the em-box floor; lowered deeper
    // than that, what an arch holds still stands no flatter than `1 / HELD_ASPECT` of its own proportions.
    const sy = deep ? Math.max((bH + dy) / bH, sx * aspect * HELD_ASPECT) : Math.max(0.82, (bH + dy) / bH)
    for (let i = 0; i < b.length; i++) {
      const [x0, y0, x1, y1] = origTargets[i]
      b[i].target = [
        anchorX + (x0 - anchorX) * sx,
        bY0 + (y0 - bY0) * sy,
        anchorX + (x1 - anchorX) * sx,
        bY0 + (y1 - bY0) * sy,
      ]
    }
  }

  const baseScore = 3 * base.raw + base.clear
  const allowed = scales.filter(sx => sx === 1.0 || sx >= narrowest)
  const search = (deep = false) => {
    let best = { sx: 1.0, dy: 0, score: baseScore, cost: Infinity, clears: false, deep }

    for (const sx of allowed) {
      for (const dy of deep ? HELD_LOWERINGS.map(share => -share * bH) : shifts) {
        if (sx === 1.0 && dy === 0) continue
        if (!deep && sx < 1.0 && dy < -45) continue
        applyCandidate(sx, dy, deep)
        const ov = overlapMetrics(maskA, clearMaskA, b, bCx, size)
        const score = 3 * ov.raw + ov.clear
        const clears = ov.raw <= RAW_OVERLAP_TOL && ov.clear <= tol
        const cost = deep ? -dy / bH + HELD_NARROWING * (1 - sx)
          : Math.abs(dy) + (twoSidedSqueeze ? 320 : 450) * (1 - sx)
        const better = (clears && !best.clears)
          || (clears && best.clears && cost < best.cost)
          || (!clears && !best.clears && score < best.score - 0.005)
        if (better) best = { sx, dy, score, cost, clears, deep }
      }
    }
    return best
  }
  let best = search()
  // Keep the learned centre when moving it cannot produce a clearing placement within the limits.
  if (anchorX !== bCx && !best.clears) {
    anchorX = bCx
    best = search()
  }
  // What its own proportions keep from narrowing far enough is lowered further instead.
  if (!best.clears && allowed.length < scales.length) {
    const lowered = search(true)
    if (lowered.clears || lowered.score < best.score - 0.005) best = lowered
    // What the layout already drew as narrow as its proportions allow, under an arch drawn as one cut,
    // is given room by drawing the arch shorter, its top kept, where that costs less than lowering it.
    if (allowed.length === 1 && a.length === 1 && a[0].target[3] > boxB[3]) {
      const [arch] = a, laid = arch.target.slice(), lowest = best.clears ? -best.dy / bH : Infinity
      const shorten = (/** @type {number} */ height) => { arch.target = [laid[0], laid[3] - (laid[3] - laid[1]) * height, laid[2], laid[3]] }
      let shortest = null
      for (const height of ARCH_HEIGHTS) {
        shorten(height)
        const mask = fill(groupRings(a), size, EM_BOX), clearMask = dilateMask(mask, size, 1)
        for (const share of [0, ...HELD_LOWERINGS]) {
          const cost = share + ARCH_SHORTENING * (1 - height)
          if (cost >= Math.min(lowest, shortest?.cost ?? Infinity)) break
          applyCandidate(1, -share * bH, true)
          const ov = overlapMetrics(mask, clearMask, b, bCx, size)
          if (ov.raw <= RAW_OVERLAP_TOL && ov.clear <= tol) { shortest = { height, share, cost }; break }
        }
      }
      if (shortest) {
        shorten(shortest.height)
        best = { sx: 1, dy: -shortest.share * bH, score: 0, cost: shortest.cost, clears: true, deep: true }
      } else arch.target = laid
    }
  }

  if (best.clears || best.score < baseScore - 0.005) {
    applyCandidate(best.sx, best.dy, best.deep)
    return true
  }

  for (let i = 0; i < b.length; i++) b[i].target = origTargets[i]
  return shrunkBar
}
