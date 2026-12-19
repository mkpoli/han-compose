// A 儿 turns the foot of its right stroke into a bar, while 八 and the 八 atop 谷 taper to a point.
// A description writing 儿 is no drawing of a glyph whose topmost right stroke has no foot.
import { fill, pyRound, rings } from './geometry.js'

/** @typedef {{light: ArrayLike<number>, ops: any[]}} Contour */
/** @typedef {{contours: Contour[]}} Glyph */

const SIZE = 40
const RASTER = 64
const TOP = 0.18
const FOOT = 0.18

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
