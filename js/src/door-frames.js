// @ts-check
// 戶 and 户 as the frame of ⿸, where a face's enclosing cuts draw another form of the door or none.
// The face's own glyph is raised to the shape a door has over another part: each bar keeps its
// thickness and moves as a whole, and the leg lengthens. `door-frames.json` holds, per face, where
// each height of the glyph goes (`leg`: those left of an x), for a separate top stroke how far its far
// end comes down (`lean`), and the room for the framed part (`held`).
import { derived } from './geometry.js'
import frames from './door-frames.json' with { type: 'json' }

/** @typedef {{ y: number[][], lean?: number[], leg?: { x: number, y: number[][] }, held?: number[] }} Frame */

/** @param {string} style @param {any} node @returns {Frame | null} */
export const doorFrame = (style, node) =>
  typeof node === 'string' ? /** @type {any} */ (frames)[style]?.[node] ?? null : null

/** @param {number[][]} knots @param {number} y */
function heightOf(knots, y) {
  let i = 1
  while (i < knots.length - 1 && y > knots[i][0]) i++
  const [[a, to], [b, end]] = [knots[i - 1], knots[i]]
  return to + (y - a) * (end - to) / (b - a)
}

/** @param {any} glyph @param {Frame} frame */
export function raisedDoor(glyph, frame) {
  const door = /** @type {any} */ (derived(glyph, glyph.contours.map((/** @type {any} */ c) => {
    const n = c.light.length / 2, xs = [], ys = []
    for (let i = 0; i < n; i++) { xs.push(c.light[2 * i]); ys.push(c.light[2 * i + 1]) }
    const left = Math.min(...xs), wide = Math.max(...xs) - left
    const [from, drop] = frame.lean ?? [Infinity, 0]
    const lean = Math.min(...ys) >= from ? drop : 0
    const light = Float64Array.from(c.light), heavy = Float64Array.from(c.heavy)
    for (let i = 0; i < n; i++) {
      const by = heightOf(frame.leg && xs[i] < frame.leg.x ? frame.leg.y : frame.y, ys[i]) - ys[i] - lean * (xs[i] - left) / wide
      light[2 * i + 1] += by
      heavy[2 * i + 1] += by
    }
    return { ...c, light, heavy }
  })))
  if (frame.held) door.held = frame.held
  return door
}
