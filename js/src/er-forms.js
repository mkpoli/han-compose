// A 儿 turns the foot of its right stroke into a bar, while 八 and the 八 atop 谷 taper to a point.
// A description writing 儿 is no drawing of a glyph whose topmost right stroke has no foot.
import { fill, pointsBox, pyRound, rings } from './geometry.js'

/** @typedef {{light: ArrayLike<number>, ops: any[]}} Contour */
/** @typedef {{contours: Contour[]}} Glyph */
/** @typedef {{ char: string, op: string, ok: string[], mode: 'top' | 'mid', j: number }} TopErDonor */

const SIZE = 40
const RASTER = 64
const TOP = 0.18
const FOOT = 0.18

/**
 * Compact footed 儿 donors cut from glyphs where the face draws a flat, hookless 儿 in a top or
 * middle stack (`沿`/`船`/`鉛` draw 㕣 with a top 儿 in Kai; `鎫` draws a flat 儿 between 𠬦 and 夊).
 * @type {readonly TopErDonor[]}
 */
export const TOP_ER_DONORS = [
  { char: '鎫', op: '⿳', ok: ['𠬦', '夊'], mode: 'mid', j: 0 },
  { char: '沿', op: '⿱', ok: ['口'], mode: 'top', j: 1 },
  { char: '船', op: '⿱', ok: ['口'], mode: 'top', j: 1 },
  { char: '鉛', op: '⿱', ok: ['口'], mode: 'top', j: 1 },
]

/**
 * Locate the two contour indices of a compact right-side 儿 inside a donor glyph (`mode === 'top'`
 * for ⿰X㕣, `mode === 'mid'` for ⿰釒⿳𠬦儿夊). Returns null when the strokes do not separate cleanly.
 * @param {Glyph | null | undefined} glyph
 * @param {'top' | 'mid'} mode
 * @returns {{ indices: number[], box: number[] } | null}
 */
export function cutTopErDonor(glyph, mode) {
  if (!glyph?.contours?.length) return null
  const boxes = glyph.contours.map((c, i) => ({ i, b: pointsBox(Array.from(c.light)) }))
  const all = pointsBox(glyph.contours.flatMap(c => Array.from(c.light)))
  const w = all[2] - all[0], h = all[3] - all[1]
  if (w <= 0 || h <= 0) return null
  const kept = mode === 'mid'
    ? boxes.filter(({ b }) => {
        const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2
        return cx > all[0] + 0.42 * w && cy > all[1] + 0.32 * h && cy < all[1] + 0.65 * h
      })
    : boxes.filter(({ b }) => {
        const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2
        return cx > all[0] + 0.38 * w && cy > all[1] + 0.50 * h
      })
  if (kept.length !== 2) return null
  const indices = kept.map(item => item.i)
  const box = pointsBox(indices.flatMap(i => Array.from(glyph.contours[i].light)))
  return { indices, box }
}

/**
 * The width across the foot of the rightmost top stroke in `glyph`'s `region`, as a share of the
 * region's ink width. Null where the region holds no ink.
 * @param {Glyph} glyph
 * @param {number[]} region
 * @returns {number | null}
 */
export function erFoot(glyph, region) {
  if (!glyph?.contours?.length || !(region[2] > region[0] && region[3] > region[1])) return null
  const raster = fill(rings(glyph.contours, glyph.contours.map(c => c.light), 6), RASTER, region)
  let left = RASTER, top = RASTER, right = -1, bottom = -1
  for (let row = 0; row < RASTER; row++) {
    for (let col = 0; col < RASTER; col++) {
      if (!raster[row * RASTER + col]) continue
      if (col < left) left = col
      if (col > right) right = col
      if (row < top) top = row
      if (row > bottom) bottom = row
    }
  }
  if (right < 0) return null
  const rows = bottom - top + 1, cols = right - left + 1
  if (rows < 2 || cols < 2) return null
  const grid = new Uint8Array(SIZE * SIZE)
  for (let row = 0; row < SIZE; row++) {
    const sourceRow = top + Math.trunc(row * (rows - 1) / (SIZE - 1))
    for (let col = 0; col < SIZE; col++) {
      const sourceCol = left + Math.trunc(col * (cols - 1) / (SIZE - 1))
      grid[row * SIZE + col] = raster[sourceRow * RASTER + sourceCol]
    }
  }
  /** @type {{ cells: number[], top: number, cx: number }[]} */
  const components = []
  const seen = new Uint8Array(SIZE * SIZE)
  for (let start = 0; start < grid.length; start++) {
    if (!grid[start] || seen[start]) continue
    const cells = /** @type {number[]} */ ([])
    const stack = /** @type {number[]} */ ([start])
    seen[start] = 1
    let topRow = SIZE, sumX = 0
    while (stack.length) {
      const cell = /** @type {number} */ (stack.pop())
      const row = Math.floor(cell / SIZE), col = cell % SIZE
      cells.push(cell)
      if (row < topRow) topRow = row
      sumX += col
      for (const next of [cell - SIZE, cell + SIZE, cell - 1, cell + 1]) {
        if (next < 0 || next >= grid.length || seen[next] || !grid[next]) continue
        if (next === cell - 1 && col === 0) continue
        if (next === cell + 1 && col === SIZE - 1) continue
        seen[next] = 1
        stack.push(next)
      }
    }
    components.push({ cells, top: topRow, cx: sumX / cells.length })
  }
  if (!components.length) return null
  const topRow = Math.min(...components.map(component => component.top))
  const band = Math.max(2, Math.trunc(TOP * SIZE))
  const topComponents = components.filter(component => component.top <= topRow + band)
  const stroke = topComponents.reduce((best, component) => component.cx > best.cx ? component : best)
  const strokeTop = Math.min(...stroke.cells.map(cell => Math.floor(cell / SIZE)))
  const strokeBottom = Math.max(...stroke.cells.map(cell => Math.floor(cell / SIZE)))
  const height = strokeBottom - strokeTop + 1
  const lowest = /** @type {Map<number, number[]>} */ (new Map())
  for (const cell of stroke.cells) {
    const row = Math.floor(cell / SIZE), col = cell % SIZE
    const span = lowest.get(row) ?? [col, col]
    if (col < span[0]) span[0] = col
    if (col > span[1]) span[1] = col
    lowest.set(row, span)
  }
  const n = Math.max(1, pyRound(FOOT * height))
  let foot = 0
  for (let row = strokeBottom - n + 1; row <= strokeBottom; row++) {
    const span = lowest.get(row)
    if (span) foot += span[1] - span[0] + 1
  }
  return foot / n / SIZE
}

/**
 * Whether the rightmost contour whose center falls inside `region` contains any curve command
 * (`Q` or `C`), as opposed to a sharp pure-polygon L-corner (`M1L1L1L1L1L1`, e.g. Plangothic's
 * `𱦎`). Returns `null` when no contour center falls inside `region`.
 * @param {Glyph} glyph
 * @param {number[]} region
 * @returns {boolean | null}
 */
export function erCurved(glyph, region) {
  if (!glyph?.contours?.length || !(region[2] > region[0] && region[3] > region[1])) return null
  /** @type {{ contour: Contour, cx: number } | null} */
  let right = null
  for (const contour of glyph.contours) {
    if (!contour.light || contour.light.length < 6) continue
    if (!contour.ops.some(op => op[0] === 'L' || op[0] === 'Q' || op[0] === 'C')) continue
    const b = pointsBox(Array.from(contour.light))
    if (!(b[2] > b[0] && b[3] > b[1])) continue
    const cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2
    if (cx < region[0] || cx > region[2] || cy < region[1] || cy > region[3]) continue
    if (!right || cx > right.cx) right = { contour, cx }
  }
  if (!right) return null
  return right.contour.ops.some(op => op[0] === 'Q' || op[0] === 'C')
}
