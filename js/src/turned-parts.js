// Parts turned by an angle, ⿿[90]足. The outlines themselves are turned, so a turned part is weighted
// and measured where it stands. `turned_parts.py` is the same in Python.
import { derived, drawnBox, drawnContours, runsBack, scaleOf, union } from './geometry.js'

/** The most a part turned by other than a quarter grows to fill its region. */
const GROWN = 1.4

/** The room a part is composed in so that it fills `region` once turned: on its side for a quarter turn.
 *  @param {number[]} region @param {number} angle */
export function turnedRoom(region, angle) {
  if (angle % 180 !== 90) return region
  const [x0, y0, x1, y1] = region, x = (x0 + x1) / 2, y = (y0 + y1) / 2
  return [x - (y1 - y0) / 2, y - (x1 - x0) / 2, x + (y1 - y0) / 2, y + (x1 - x0) / 2]
}

/** @typedef {{ cos: number, sin: number, size: number, from: number[], to: number[] }} Turn */
/** A point turned. @param {Turn} turn @param {number} x @param {number} y @returns {[number, number]} */
const at = ({ cos, sin, size, from, to }, x, y) => {
  const dx = x - from[0], dy = y - from[1]
  return [to[0] + (dx * cos + dy * sin) * size, to[1] + (dy * cos - dx * sin) * size]
}
/** The box round a box once turned. @param {Turn} turn @param {number[]} box */
export function boxOf(turn, [x0, y0, x1, y1]) {
  const points = [at(turn, x0, y0), at(turn, x1, y0), at(turn, x1, y1), at(turn, x0, y1)]
  const xs = points.map(p => p[0]), ys = points.map(p => p[1])
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
}
/** The turn by `angle` degrees clockwise about the region's middle.
 *  @param {number[]} region @param {number} angle @returns {Turn} */
function turnAbout(region, angle) {
  const middle = [(region[0] + region[2]) / 2, (region[1] + region[3]) / 2]
  const exact = angle % 90 === 0 ? [[1, 0], [0, 1], [-1, 0], [0, -1]][angle / 90] : null
  const [cos, sin] = exact ?? [Math.cos(angle * Math.PI / 180), Math.sin(angle * Math.PI / 180)]
  return { cos, sin, size: 1, from: middle, to: middle }
}
/** That turn, sized and moved so that the drawn `bounds` once turned stand in the middle of the region.
 *  @param {Turn} turn @param {number[]} region @param {number[]} bounds @returns {Turn} */
function seated(turn, region, bounds) {
  const w = bounds[2] - bounds[0], h = bounds[3] - bounds[1]
  if (!(w > 0 && h > 0)) return turn
  const size = Math.min((region[2] - region[0]) / w, (region[3] - region[1]) / h, GROWN)
  const middle = turn.from
  return { ...turn, size, to: [middle[0] - ((bounds[0] + bounds[2]) / 2 - middle[0]) * size, middle[1] - ((bounds[1] + bounds[3]) / 2 - middle[1]) * size] }
}
/** The turn of `boxes` into the region. @param {number[]} region @param {number} angle @param {number[][]} boxes */
export function turnInto(region, angle, boxes) {
  const turn = turnAbout(region, angle)
  return angle % 90 === 0 || !boxes.length ? turn : seated(turn, region, union(boxes.map(box => boxOf(turn, box))))
}

/** The box round flat points. @param {ArrayLike<number>[]} rows */
function bounds(rows) {
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  for (const row of rows) for (let i = 0; i < row.length; i += 2) {
    box[0] = Math.min(box[0], row[i]); box[2] = Math.max(box[2], row[i])
    box[1] = Math.min(box[1], row[i + 1]); box[3] = Math.max(box[3], row[i + 1])
  }
  return box
}

/** The placed parts turned by `angle` degrees clockwise within the region, in place.
 *  @param {any[]} parts @param {number[]} region @param {number} angle */
export function turnParts(parts, region, angle) {
  const quarter = angle % 180 === 90, about = turnAbout(region, angle)
  /** @type {(row: ArrayLike<number>, turn: Turn) => Float64Array} */
  const turned = (row, turn) => {
    const out = new Float64Array(row.length)
    for (let i = 0; i < out.length; i += 2) [out[i], out[i + 1]] = at(turn, row[i], row[i + 1])
    return out
  }
  // Both masters where they are drawn.
  const drawn = parts.map(p => p.part.contours.length
    ? { light: drawnContours({ ...p, weight: [0, 0] }), heavy: drawnContours({ ...p, weight: [1, 1] }) } : null)
  const inked = drawn.flatMap(d => d ? d.light.map((/** @type {ArrayLike<number>} */ row) => turned(row, about)) : [])
  const turn = angle % 90 === 0 || !inked.length ? about : seated(about, region, bounds(inked))
  const only = { ...turn, size: 1 }
  /** Points at the size they are turned at, still upright. @param {ArrayLike<number>} row */
  const sized = row => Float64Array.from(row, (v, i) => turn.from[i % 2] + (v - turn.from[i % 2]) * turn.size)
  parts.forEach((p, i) => {
    const ink = drawn[i], scale = scaleOf(p), size = turn.size
    // Turned by a quarter a box stays a box; by any other angle the ink's own is closer.
    const box = angle % 90 === 0 || !ink ? boxOf(turn, drawnBox(p)) : bounds(ink.light.map((/** @type {ArrayLike<number>} */ row) => turned(row, turn)))
    if (ink) {
      const back = runsBack(p)
      const contours = p.part.contours.map((/** @type {any} */ c, /** @type {number} */ k) => {
        const baked = c.scaled ?? [1, 1], drawnAt = [baked[0] * scale[0] * size, baked[1] * scale[1] * size]
        const width = c.width && [c.width[0] * scale[0] * size, c.width[1] * scale[1] * size]
        // A quarter turn exchanges the axes; any other angle mixes them.
        const swap = (/** @type {number[]} */ v) => quarter ? [v[1], v[0]] : angle % 90 === 0 ? v : [Math.sqrt(v[0] * v[1]), Math.sqrt(v[0] * v[1])]
        const light = turned(ink.light[k], turn)
        // Two quarter turns leave a part upright, or on its head.
        const upright = angle % 180 === 0 || quarter && c.upright?.quarter ? undefined
          : { light: sized(ink.light[k]), heavy: sized(ink.heavy[k]), scaled: drawnAt, width, turn: only, quarter, drawn: light }
        return { ...c, light, heavy: turned(ink.heavy[k], turn), scaled: swap(drawnAt), ...(width ? { width: swap(width) } : {}), upright }
      })
      p.part = derived({}, contours, box)
      if (back) p.part.reverse = true
    }
    p.source = box.slice(); p.target = box.slice()
    if (quarter) {
      p.weight = [p.weight[1], p.weight[0]]
      if (p.weightLimit) p.weightLimit = [p.weightLimit[1], p.weightLimit[0]]
    }
    if (p.balanceBox) p.balanceBox = bounds(ink ? ink.light.map((/** @type {ArrayLike<number>} */ row) => turned(row, turn)) : [])
    delete p.hostPlacement
    // A flip that moves nothing: repairs made for upright glyphs pass a part with flips over.
    p.flips = [{ x: false, y: false, about: turn.to }]
  })
}

/** Whether every contour of a part is still where the turn left it. @param {any} p */
const isTurned = p => p.part?.contours?.length > 0 && p.part.contours.every((/** @type {any} */ c) => c.upright && c.light === c.upright.drawn)

/** `balance` with every turned part shown to it upright: a stem lying down keeps a stem's width.
 *  @param {any[]} group @param {(group: any[]) => void} balance */
export function balanceUpright(group, balance) {
  if (!group.some(isTurned)) { balance(group); return }
  const seen = group.map(p => {
    if (!isTurned(p)) return null
    const { quarter } = p.part.contours[0].upright
    const contours = p.part.contours.map((/** @type {any} */ c) => ({ ...c, light: c.upright.light, heavy: c.upright.heavy, scaled: c.upright.scaled, width: c.upright.width }))
    const source = bounds(contours.map((/** @type {any} */ c) => c.light)), [sx, sy] = scaleOf(p)
    const scale = quarter ? [sy, sx] : [Math.sqrt(sx * sy), Math.sqrt(sx * sy)]
    const middle = [(source[0] + source[2]) / 2, (source[1] + source[3]) / 2]
    /** @param {number[]} half */
    const round = half => [middle[0] - half[0], middle[1] - half[1], middle[0] + half[0], middle[1] + half[1]]
    const half = [(source[2] - source[0]) / 2 * scale[0], (source[3] - source[1]) / 2 * scale[1]]
    const wide = quarter && p.balanceBox ? round([(p.balanceBox[3] - p.balanceBox[1]) / 2, (p.balanceBox[2] - p.balanceBox[0]) / 2]) : undefined
    return { view: { ...p, part: derived(p.part, contours, source), source, target: round(half), balanceBox: wide, flips: undefined,
      ...(p.weightLimit && quarter ? { weightLimit: [p.weightLimit[1], p.weightLimit[0]] } : {}) }, half, middle, quarter }
  })
  balance(group.map((p, i) => seen[i]?.view ?? p))
  group.forEach((p, i) => {
    const was = seen[i]
    if (!was) return
    const { view, half, middle, quarter } = was
    // A lone stroke is brought to its width by its box.
    const grown = [0, 1].map(axis => half[axis] > 0 ? (view.target[axis + 2] - view.target[axis]) / 2 / half[axis] : 1)
    if (quarter) {
      p.weight = [view.weight[1], view.weight[0]]
      const x = (p.target[0] + p.target[2]) / 2, y = (p.target[1] + p.target[3]) / 2
      const w = (p.target[2] - p.target[0]) / 2 * grown[1], h = (p.target[3] - p.target[1]) / 2 * grown[0]
      p.target = [x - w, y - h, x + w, y + h]
      return
    }
    // Between the axes neither master's growth lies along x or y: the part is weighted, then turned.
    p.weight = [0, 0]
    p.part = derived(p.part, p.part.contours.map((/** @type {any} */ c) => {
      const { light, heavy, turn } = c.upright, drawn = new Float64Array(light.length)
      /** @param {number} k */
      const placed = k => middle[k % 2] + (light[k] + (heavy[k] - light[k]) * view.weight[k % 2] - middle[k % 2]) * grown[k % 2]
      for (let k = 0; k < drawn.length; k += 2) [drawn[k], drawn[k + 1]] = at(turn, placed(k), placed(k + 1))
      return { ...c, light: drawn, heavy: drawn, upright: { ...c.upright, drawn } }
    }), p.part.box)
  })
}
