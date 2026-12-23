// @ts-check
// Hooked 小 (U+5C0F) turns the foot of its center vertical stroke left into a hook, while hookless
// 𡭔 (U+21B54) drops straight down. A description writing 小 is no drawing of a glyph or host cut
// whose center vertical stroke has no leftward hook, and a description writing 𡭔 is no drawing of
// one that hooks left.
import { fill, rings } from './geometry.js'

/** @typedef {{ light: ArrayLike<number>, ops: any[] }} Contour */
/** @typedef {{ contours: Contour[] }} Glyph */

const SIZE = 40
const RASTER = 64
const TOP_BAND = 0.35
const MIN_STEM = 0.30
const CROSSBAR = 0.12

/**
 * Leftward hook protrusion at the bottom of the center vertical stroke of 小/𡭔 in `region`, as a
 * share of the ink width. Traces the center vertical stem row by row and stops before any
 * horizontal crossbar (such as 冋's top bar in 尙) that extends to the right of the stem.
 * Null when `region` holds no center vertical stem.
 * @param {Glyph} glyph
 * @param {number[]} region
 * @returns {number | null}
 */
export function xiaoHook(glyph, region) {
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
  if (rows < 4 || cols < 4) return null
  const grid = new Uint8Array(SIZE * SIZE)
  for (let row = 0; row < SIZE; row++) {
    const sourceRow = top + Math.trunc(row * (rows - 1) / (SIZE - 1))
    for (let col = 0; col < SIZE; col++) {
      const sourceCol = left + Math.trunc(col * (cols - 1) / (SIZE - 1))
      grid[row * SIZE + col] = raster[sourceRow * RASTER + sourceCol]
    }
  }
  /** @param {number} row @returns {Array<[number, number]>} */
  const runsIn = row => {
    /** @type {Array<[number, number]>} */
    const out = []
    let col = 0
    while (col < SIZE) {
      if (!grid[row * SIZE + col]) { col++; continue }
      const start = col
      while (col < SIZE && grid[row * SIZE + col]) col++
      out.push([start, col - 1])
    }
    return out
  }
  /** @type {{ row: number, run: [number, number] } | null} */
  let seed = null
  for (let row = 0; row < Math.trunc(TOP_BAND * SIZE); row++) {
    const cands = runsIn(row).filter(([a, b]) => {
      const mid = (a + b) / 2
      return mid >= 0.32 * SIZE && mid <= 0.68 * SIZE && (b - a) <= 0.35 * SIZE
    })
    if (cands.length) {
      cands.sort((a, b) => Math.abs((a[0] + a[1]) / 2 - SIZE / 2) - Math.abs((b[0] + b[1]) / 2 - SIZE / 2))
      seed = { row, run: cands[0] }
      break
    }
  }
  if (!seed) return null
  /** @type {Array<[number, number, number]>} */
  const traced = [[seed.row, seed.run[0], seed.run[1]]]
  let cur = seed.run
  for (let row = seed.row + 1; row < SIZE; row++) {
    const ov = runsIn(row).filter(([a, b]) => b >= cur[0] - 1 && a <= cur[1] + 1)
    if (!ov.length) break
    let lo = SIZE, hi = -1
    for (const [a, b] of ov) {
      if (a < lo) lo = a
      if (b > hi) hi = b
    }
    cur = [lo, hi]
    traced.push([row, lo, hi])
  }
  if (traced.length < Math.trunc(MIN_STEM * SIZE)) return null
  const n = traced.length
  const shaftStart = Math.trunc(0.15 * n)
  const shaftEnd = Math.max(shaftStart + 1, Math.trunc(0.50 * n))
  const shaftL = traced.slice(shaftStart, shaftEnd).map(t => t[1]).sort((a, b) => a - b)
  const shaftR = traced.slice(shaftStart, shaftEnd).map(t => t[2]).sort((a, b) => a - b)
  const medL = shaftL[shaftL.length >> 1]
  const medR = shaftR[shaftR.length >> 1]
  let maxExt = 0
  for (let i = Math.trunc(0.45 * n); i < n; i++) {
    const [, rl, rr] = traced[i]
    if (rr - medR > CROSSBAR * SIZE) break
    const ext = (medL - rl) / SIZE
    if (ext > maxExt) maxExt = ext
  }
  return maxExt
}
