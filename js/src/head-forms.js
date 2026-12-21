// The head a glyph draws over 幺幺: 兹's two dots leaning in over its bar (䒑), or 茲's grass, whose
// uprights stand straight through it. Unicode unifies neither with the other, but a face draws its
// characters with the head of its own region (Noto Sans CJK JP draws 嬨 with grass, Plangothic draws
// 𬣐 with dots), so a description writing one head is no drawing of a glyph showing the other.
import { fill, pointsBox, rings } from './geometry.js'

/** Units of the em a pixel of the raster covers. */
const UNIT = 8
/** The least share of its operand's width the bar under a head spans. */
const BAR = 0.5
/** How far above its bar a head is read, as a share of the bar's width. */
const ABOVE = 0.3

/** @typedef {{contours: {light: ArrayLike<number>, ops: any[]}[]}} Glyph */
/** @typedef {{ mask: Uint8Array, size: number, x0: number, y1: number, unit: number }} Raster */
/** @type {WeakMap<object, Raster>} */
const rasters = new WeakMap()

/** The ink of `glyph` as a raster over its own box, row 0 at the top. @param {Glyph} glyph @returns {Raster} */
function raster(glyph) {
  const known = rasters.get(glyph)
  if (known) return known
  const boxes = glyph.contours.map(c => pointsBox(c.light))
  const x0 = Math.min(...boxes.map(/** @param {number[]} b */ b => b[0])), y0 = Math.min(...boxes.map(/** @param {number[]} b */ b => b[1]))
  const side = Math.max(Math.max(...boxes.map(/** @param {number[]} b */ b => b[2])) - x0, Math.max(...boxes.map(/** @param {number[]} b */ b => b[3])) - y0)
  const size = Math.max(8, Math.ceil(side / UNIT))
  const mask = fill(rings(glyph.contours, glyph.contours.map(c => c.light), 4), size, [x0, y0, x0 + side, y0 + side])
  const out = { mask, size, x0, y1: y0 + side, unit: side / size }
  rasters.set(glyph, out)
  return out
}

/** The runs of ink in row `r`, as [first, last] columns. @param {Uint8Array} mask @param {number} size @param {number} r */
function runs(mask, size, r) {
  const out = []
  let start = -1
  for (let c = 0; c <= size; c++) {
    const on = c < size && mask[r * size + c]
    if (on && start < 0) start = c
    else if (!on && start >= 0) { out.push([start, c - 1]); start = -1 }
  }
  return out
}

/**
 * How far the two strokes over the first bar in `region` ([x0, y0, x1, y1], y up) of `glyph` lean,
 * as the mean shift of each stroke's middle from its top to its foot over its height: near 0 for
 * grass, whose uprights stand straight, and larger for 䒑's dots. Null where no bar spans half the
 * region, or fewer than two strokes stand over it.
 * @param {Glyph} glyph @param {number[]} region @returns {number | null}
 */
export function headLean(glyph, region) {
  if (!glyph?.contours?.length) return null
  const { mask, size, x0, y1, unit } = raster(glyph)
  const col = (/** @type {number} */ x) => Math.round((x - x0) / unit), row = (/** @type {number} */ y) => Math.round((y1 - y) / unit)
  const c0 = Math.max(0, col(region[0])), c1 = Math.min(size - 1, col(region[2]))
  const r0 = Math.max(0, row(region[3])), r1 = Math.min(size - 1, row(region[1]))
  if (c1 - c0 < 4 || r1 - r0 < 4) return null
  // The first row down the upper part of the region with a run of ink across half its width.
  let bar = null
  for (let r = r0; r <= r0 + 0.6 * (r1 - r0) && !bar; r++) {
    for (const [a, b] of runs(mask, size, r)) {
      const inside = Math.min(b, c1) - Math.max(a, c0) + 1
      if (inside >= BAR * (c1 - c0 + 1)) { bar = { r, a, b }; break }
    }
  }
  if (!bar) return null
  const height = Math.max(2, Math.round(ABOVE * (bar.b - bar.a + 1)))
  const top = Math.max(0, bar.r - height)
  // The strokes over the bar: pieces of ink in the band above it, within its span.
  const seen = new Uint8Array(size * size), pieces = []
  for (let r = top; r < bar.r; r++) for (let c = bar.a; c <= bar.b; c++) {
    const i = r * size + c
    if (!mask[i] || seen[i]) continue
    /** @type {number[][]} */
    const cells = []
    const stack = [i]
    seen[i] = 1
    while (stack.length) {
      const k = /** @type {number} */ (stack.pop()), kr = Math.floor(k / size), kc = k % size
      cells.push([kr, kc])
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = kr + dr, nc = kc + dc
        if (nr < top || nr >= bar.r || nc < bar.a || nc > bar.b) continue
        const n = nr * size + nc
        if (mask[n] && !seen[n]) { seen[n] = 1; stack.push(n) }
      }
    }
    if (cells.length >= 4) pieces.push(cells)
  }
  if (pieces.length < 2) return null
  const leans = pieces.sort((a, b) => b.length - a.length).slice(0, 2).map(cells => {
    const rows = cells.map(([r]) => r), first = Math.min(...rows), last = Math.max(...rows), span = last - first + 1
    if (span < 2) return null
    const third = Math.max(1, Math.round(span / 3))
    const middle = (/** @type {(r: number) => boolean} */ pick) => { const xs = cells.filter(([r]) => pick(r)).map(([, c]) => c); return xs.reduce((s, c) => s + c, 0) / xs.length }
    return Math.abs(middle(r => r >= last - third + 1) - middle(r => r < first + third)) / span
  })
  const [a, b] = leans
  return a === null || b === null ? null : (a + b) / 2
}
