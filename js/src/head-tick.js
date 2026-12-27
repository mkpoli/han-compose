// @ts-check
// The falling stroke over a frame (𠂨, ⿱丿冊, ⿱丿冂). A face draws it there as a short slanted tick whose
// foot lands on the frame's top bar, as in 舟 and 向, where its glyph of 丿 is the long stroke that
// stands alone.

import { groupRings, mapped, placed } from './geometry.js'

/** The stroke of `stroke-donor-cuts.json` cut at the head of 舟, and the character it is cut from. */
export const TICK = '㇒F', TICK_HOST = '舟'
const FALLS = new Set(['丿', '㇒'])
/** Where the middle of the tick stands across the frame, how far along the tick its foot is, and how far
 *  the foot sinks into the bar, as a share of the bar. */
const SEAT = { across: 0.42, foot: 0.15, sink: 0.5 }

/** The frame under a falling stroke that heads `node`, or null where it heads anything else.
 *  @param {any} node @param {(node: any) => boolean} isFrame @returns {any} */
export function tickedFrame(node, isFrame) {
  if (!Array.isArray(node) || /** @type {any} */ (node).note || node[0] !== '⿱' || node.length !== 3 || !FALLS.has(node[1])) return null
  return isFrame(node[2]) ? node[2] : null
}

/** The least and greatest coordinate along the other axis of the ink of `parts` at `value` on `axis`, or
 *  null where there is none.
 *  @param {any[]} parts @param {0 | 1} axis @param {number} value @returns {[number, number] | null} */
export function inkAcross(parts, axis, value) {
  let least = Infinity, most = -Infinity
  for (const ring of groupRings(parts)) {
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length, a = ring[i + axis], b = ring[j + axis]
      if ((a <= value) === (b <= value)) continue
      const at = ring[i + 1 - axis] + (value - a) / (b - a) * (ring[j + 1 - axis] - ring[i + 1 - axis])
      least = Math.min(least, at)
      most = Math.max(most, at)
    }
  }
  return least < most ? [least, most] : null
}

/** The tick and the frame under it, in `region`. `legs` are the outer edges of the frame's two legs, `draw`
 *  draws the frame in a box, `tick` is the cut, `host` the box of the whole character it was cut from, `ink`
 *  that character's ink and `bar` how thick its bars are.
 *  @param {{ region: number[], legs: number[], draw: (box: number[]) => any[], tick: any, host: number[], ink: number, bar: number }} options
 *  @returns {any[] | null} */
export function seatTick({ region, legs, draw, tick, host, ink, bar }) {
  const [x0, y0, x1, y1] = region, height = y1 - y0
  const sy = height / (host[3] - host[1])
  const sx = Math.min(sy, Math.sqrt(sy * (x1 - x0) / (host[2] - host[0])))
  const [a, b, c, d] = tick.box, w = (c - a) * sx, h = (d - b) * sy
  const left = legs[0] + SEAT.across * (legs[1] - legs[0]) - w / 2
  const box = [x0, y0, x1, y1 - h]
  const frame = draw(box)
  // The tick meets the bar at its foot, on the left; a brush-drawn bar rises to the right of it.
  const under = inkAcross(frame, 0, left + w * SEAT.foot)
  if (!under) return null
  const foot = under[1] - SEAT.sink * bar * sy
  // Ink that starts in the lower half of the box is no top bar.
  if (foot - y0 < (box[3] - y0) / 2) return null
  const grown = [x0, y0, x1, y0 + (box[3] - y0) ** 2 / (foot - y0)]
  for (const part of frame) {
    part.target = mapped(part.target, box, grown)
    if (part.flips) part.flips = part.flips.map((/** @type {any} */ flip) => ({ ...flip, about: mapped([...flip.about, ...flip.about], box, grown).slice(0, 2) }))
  }
  return [{ ...placed(tick, tick.box, [left, y1 - h, left + w, y1], ink, `cut ${TICK_HOST}`), balanceBox: host }, ...frame]
}
