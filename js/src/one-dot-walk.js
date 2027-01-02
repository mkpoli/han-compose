// @ts-nocheck
// The walk written with one dot (⻌, U+2ECC). A cut of a walk is filed under 辶 whichever its host draws, and most
// hosts of Sans, Serif, Woodblock and Pen draw two dots: where the description says ⻌, one is taken out. ⻍, ⻎
// and 辶 stay as the face draws them.

import { makePart, pointsBox } from './geometry.js'

/** The walk with one dot. */
export const ONE_DOT_WALK = '⻌'

/** What makes a contour a dot of the walk, as shares of the walk's width and height: where it may start and end from
 *  the left, how tall it may be, and how high over the foot of the sweep it stands. */
const DOT = { start: 0.22, end: 0.4, tall: 0.36, over: 0.35 }
/** The share of the drawing's width the sweep spans. */
const SWEEP = 0.6
/** A contour under this share of the walk's width and height is a scrap a cut left behind, never a dot. */
const SCRAP = 0.04

/** The indices of the walk's two dots among contours of the boxes `boxes`, the upper one first, and of the scraps
 *  beside them, or null where it has not two. */
export function walkDots(boxes) {
  const x0 = Math.min(...boxes.map(b => b[0])), x1 = Math.max(...boxes.map(b => b[2]))
  const sweep = boxes.filter(b => b[2] - b[0] >= SWEEP * (x1 - x0)).sort((a, b) => a[1] - b[1])[0]
  if (!sweep) return null
  const width = sweep[2] - sweep[0], height = Math.max(...boxes.map(b => b[3])) - sweep[1]
  const beside = boxes.map((b, i) => [b, i]).filter(([b]) => b !== sweep && b[0] <= sweep[0] + DOT.start * width
    && b[2] <= sweep[0] + DOT.end * width && b[3] - b[1] <= DOT.tall * height && b[1] >= sweep[1] + DOT.over * height)
  const scrap = ([b]) => b[2] - b[0] < SCRAP * width && b[3] - b[1] < SCRAP * height, dots = beside.filter(d => !scrap(d))
  if (dots.length !== 2) return null
  const [upper, lower] = dots.sort(([a], [b]) => b[1] + b[3] - a[1] - a[3]).map(([, i]) => i)
  return [upper, lower, beside.filter(scrap).map(([, i]) => i)]
}

const moved = (points, dx, dy) => points.map((value, i) => value + (i % 2 ? dy : dx))

/** `part` with one dot halfway between its walk's two, or null where it has not two. */
export function oneDotWalk(part) {
  const boxes = part.contours.map(c => pointsBox(c.light)), dots = walkDots(boxes)
  if (!dots) return null
  const [upper, lower, scraps] = dots, a = boxes[upper], b = boxes[lower]
  const dx = (b[0] + b[2] - a[0] - a[2]) / 4, dy = (b[1] + b[3] - a[1] - a[3]) / 4
  const contours = part.contours.map((c, i) => i === upper ? { ...c, light: moved(c.light, dx, dy), heavy: moved(c.heavy, dx, dy) } : c)
    .filter((_, i) => i !== lower && !scraps.includes(i))
  return { ...makePart(contours, part.box), ...(part.reverse ? { reverse: true } : {}) }
}

/** Leaves one dot to the walk of `parts`, a walk and what it holds. The walk comes first; the strokes of what it
 *  holds are never its dots. */
export function seatOneDot(parts) {
  const single = parts[0]?.part?.contours?.length > 2 ? oneDotWalk(parts[0].part) : null
  if (single) parts[0] = { ...parts[0], part: single }
}
